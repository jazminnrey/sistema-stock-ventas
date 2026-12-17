import { HttpStatus, Injectable } from '@nestjs/common';
import { PriceList, Prisma, StockMovementType } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user.js';
import { ApiException } from '../common/api-exception.js';
import { formatPesos } from '../common/money.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateSaleDto } from './dto/create-sale.dto.js';
import type { ListSalesQuery } from './dto/list-sales.query.js';
import { sum, unitPriceFor } from './pricing.js';
import {
  SALE_INCLUDE,
  SALE_SUMMARY_INCLUDE,
  type SaleSummaryView,
  type SaleView,
  toSaleSummaryView,
  toSaleView,
} from './sale-view.js';

/** Argentina no tiene horario de verano: siempre UTC−3. */
const AR_OFFSET = '-03:00';
const DAY_MS = 24 * 60 * 60 * 1000;

/** Hoy en Argentina, como aaaa-mm-dd. */
function todayInArgentina(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
  }).format(now);
}

/** Variante bloqueada para la venta, con su prenda y talle. */
interface LockedVariant {
  id: number;
  stock: number;
  active: boolean;
  color: string;
  productActive: boolean;
  productName: string;
  cashPrice: Prisma.Decimal;
  cardPrice: Prisma.Decimal;
  promoPrice: Prisma.Decimal | null;
  sizeLabel: string;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Ventas (RF-20 a RF-22; contrato S3 §3.2 a §3.4). */
@Injectable()
export class SalesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * POST /sales (§3.2). Todo en una transacción (RNF-08): si algo falla, no queda nada. Las variantes se
   * bloquean en orden de id (§8 #12) antes de leer el stock, así dos ventas a la vez no se cruzan.
   * HU-07: un pago a precio efectivo (lista CASH, con la promo si la prenda tiene).
   */
  async create(dto: CreateSaleDto, actor: AuthUser): Promise<SaleView> {
    const saleId = await this.prisma.$transaction(async (tx) => {
      const ids = [...new Set(dto.items.map((i) => i.variantId))].sort(
        (a, b) => a - b,
      );
      // Una sola consulta: bloquea las variantes en orden de id y trae lo que hace falta para vender.
      const rows = await tx.$queryRaw<LockedVariant[]>`
        SELECT v.id, v.stock, v.active, v.color,
               p.active AS "productActive", p.name AS "productName",
               p.cash_price AS "cashPrice", p.card_price AS "cardPrice",
               p.promo_price AS "promoPrice", s.label AS "sizeLabel"
        FROM product_variants v
        JOIN products p ON p.id = v.product_id
        JOIN sizes s ON s.id = v.size_id
        WHERE v.id IN (${Prisma.join(ids)})
        ORDER BY v.id
        FOR UPDATE OF v`;
      const variants = new Map(rows.map((row) => [row.id, row]));

      // 1. Variante existente, activa y de una prenda activa (RF-09).
      const lines = dto.items.map((item) => {
        const variant = variants.get(item.variantId);
        if (!variant?.active || !variant.productActive) {
          throw new ApiException(
            HttpStatus.BAD_REQUEST,
            'VARIANT_NOT_AVAILABLE',
            'Esa prenda o talle ya no está disponible',
          );
        }
        return { ...item, variant };
      });
      // 2. La misma variante en dos líneas.
      if (ids.length !== dto.items.length) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'DUPLICATE_ITEM',
          'Esa prenda y talle ya están en la venta',
        );
      }
      // 3. Stock suficiente (RF-22), ya con las variantes bloqueadas.
      for (const { variant, quantity } of lines) {
        if (variant.stock < quantity) throw insufficientStock(variant);
      }

      // 4. Precios del backend (§8 #1) y pagos que suman exacto el total (RF-24).
      const priceList = PriceList.CASH;
      const priced = lines.map((line) => {
        const unitPrice = unitPriceFor(line.variant, priceList);
        return { ...line, unitPrice, lineTotal: unitPrice.mul(line.quantity) };
      });
      const total = sum(priced.map((l) => l.lineTotal));
      const paid = sum(dto.payments.map((p) => new Prisma.Decimal(p.amount)));
      if (!paid.equals(total)) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'PAYMENTS_TOTAL_MISMATCH',
          `Los pagos tienen que sumar ${formatPesos(total)}`,
        );
      }

      // 5. Venta con sus líneas (precio cobrado, RF-20) y pagos; stock y movimientos SALE (RF-14).
      // Un paso por tabla: el create anidado de Prisma manda las inserciones en paralelo por la misma
      // conexión de la transacción.
      const sale = await tx.sale.create({
        data: { priceList, total, sellerId: actor.id },
        select: { id: true },
      });
      await tx.saleItem.createMany({
        data: priced.map((l) => ({
          saleId: sale.id,
          variantId: l.variant.id,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          lineTotal: l.lineTotal,
        })),
      });
      await tx.salePayment.createMany({
        data: dto.payments.map((p) => ({
          saleId: sale.id,
          method: p.method,
          amount: new Prisma.Decimal(p.amount),
          reference: p.reference ?? null,
        })),
      });
      for (const { variant, quantity } of priced) {
        // Condicional (backend/CLAUDE.md §5.2): con la fila bloqueada no debería fallar nunca.
        const { count } = await tx.productVariant.updateMany({
          where: { id: variant.id, stock: { gte: quantity } },
          data: { stock: { decrement: quantity } },
        });
        if (count === 0) throw insufficientStock(variant);
      }
      await tx.stockMovement.createMany({
        data: priced.map(({ variant, quantity }) => ({
          variantId: variant.id,
          type: StockMovementType.SALE,
          quantity: -quantity,
          stockAfter: variant.stock - quantity,
          reason: `Venta #${sale.id}`,
          userId: actor.id,
          saleId: sale.id,
        })),
      });
      return sale.id;
    });
    return this.get(saleId);
  }

  /** GET /sales (§3.3): las del día en hora de Argentina, la más nueva primero, con las anuladas. */
  async list(query: ListSalesQuery): Promise<Page<SaleSummaryView>> {
    const { page, pageSize } = query;
    const from = new Date(
      `${query.date ?? todayInArgentina()}T00:00:00${AR_OFFSET}`,
    );
    const where: Prisma.SaleWhereInput = {
      createdAt: { gte: from, lt: new Date(from.getTime() + DAY_MS) },
    };
    // Sin $transaction: adentro de una, Prisma carga las relaciones en paralelo por la misma conexión. Que
    // el total y la página salgan de lecturas separadas no cambia nada en un listado.
    const [total, sales] = await Promise.all([
      this.prisma.sale.count({ where }),
      this.prisma.sale.findMany({
        where,
        include: SALE_SUMMARY_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { items: sales.map(toSaleSummaryView), total, page, pageSize };
  }

  /** GET /sales/:id (§3.4). */
  async get(id: number): Promise<SaleView> {
    const sale = await this.prisma.sale.findUnique({
      where: { id },
      include: SALE_INCLUDE,
    });
    if (!sale) {
      throw new ApiException(
        HttpStatus.NOT_FOUND,
        'SALE_NOT_FOUND',
        'No existe esa venta',
      );
    }
    return toSaleView(sale);
  }
}

/** 409 INSUFFICIENT_STOCK: "No alcanza el stock de {prenda} talle {talle}{ color}: quedan {n}". */
function insufficientStock(variant: LockedVariant): ApiException {
  const color = variant.color === '' ? '' : ` ${variant.color}`;
  return new ApiException(
    HttpStatus.CONFLICT,
    'INSUFFICIENT_STOCK',
    `No alcanza el stock de ${variant.productName} talle ${variant.sizeLabel}${color}: quedan ${variant.stock}`,
  );
}

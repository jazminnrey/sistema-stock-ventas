import { HttpStatus, Injectable } from '@nestjs/common';
import {
  PriceList,
  Prisma,
  SaleChannel,
  SaleStatus,
  StockMovementType,
} from '@prisma/client';
import type { AuthUser } from '../auth/auth-user.js';
import { ApiException } from '../common/api-exception.js';
import {
  dayRange,
  startOfDay,
  todayInArgentina,
} from '../common/date-range.js';
import { formatPesos } from '../common/money.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateSaleDto, SaleItemInputDto } from './dto/create-sale.dto.js';
import type { PreviewSaleDto } from './dto/preview-sale.dto.js';
import type { DaySummaryQuery } from './dto/day-summary.query.js';
import type { ListSalesQuery } from './dto/list-sales.query.js';
import {
  currentYear,
  type MonthlySalesQuery,
} from './dto/monthly-sales.query.js';
import type { VoidSaleDto } from './dto/void-sale.dto.js';
import {
  acceptsCashOnly,
  cashOnlyError,
  installmentAmount,
  priceItems,
  priceListFor,
  type QuantityPrice,
  sum,
} from './pricing.js';
import {
  SALE_INCLUDE,
  SALE_SUMMARY_INCLUDE,
  type SalePreviewView,
  type SaleSummaryView,
  type SaleView,
  toSaleSummaryView,
  toSaleView,
} from './sale-view.js';
import { daySummary, type DaySummaryView } from './day-summary.js';
import { monthlySales, type MonthlySalesView } from './month-summary.js';

/** Variante que se vende, con su prenda y talle. */
interface SaleVariant {
  id: number;
  stock: number;
  active: boolean;
  color: string;
  productId: number;
  productCode: string;
  productActive: boolean;
  productName: string;
  sizeId: number;
  cashPrice: Prisma.Decimal;
  cardPrice: Prisma.Decimal | null;
  promoPrice: Prisma.Decimal | null;
  cashOnly: boolean;
  quantityPrices: QuantityPrice[];
  sizeLabel: string;
}

/** Como llega de la consulta: el JSON trae los montos como texto, para no perder decimales. */
type SaleVariantRow = Omit<SaleVariant, 'quantityPrices'> & {
  quantityPrices: { quantity: number; totalPrice: string }[];
};

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Ventas (RF-18, RF-20 a RF-22; contrato S3 §3.1 a §3.4). */
@Injectable()
export class SalesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * POST /sales/preview (§3.1, §8 #6): precios, total y stock de cada línea, sin guardar nada. Mismas
   * reglas de las líneas que la venta, sin bloquear: el stock puede cambiar hasta que se confirma.
   */
  async preview(dto: PreviewSaleDto): Promise<SalePreviewView> {
    const lines = await priceLines(
      this.prisma,
      dto.items,
      dto.priceList,
      dto.priceList === PriceList.CASH,
      false,
    );
    const total = sum(lines.map((l) => l.lineTotal));
    return {
      priceList: dto.priceList,
      items: lines.map((l) => ({
        variantId: l.variant.id,
        product: {
          id: l.variant.productId,
          code: l.variant.productCode,
          name: l.variant.productName,
        },
        size: { id: l.variant.sizeId, label: l.variant.sizeLabel },
        color: l.variant.color,
        quantity: l.quantity,
        unitPrice: l.unitPrice.toNumber(),
        lineTotal: l.lineTotal.toNumber(),
        available: l.variant.stock,
      })),
      total: total.toNumber(),
      // En un pago mixto, la cuota es de lo que va con crédito (§8 #14).
      installmentAmount: dto.installments
        ? installmentAmount(
            dto.creditAmount === undefined
              ? total
              : new Prisma.Decimal(dto.creditAmount),
            dto.installments,
          ).toNumber()
        : null,
    };
  }

  /**
   * POST /sales (§3.2). Todo en una transacción (RNF-08): si algo falla, no queda nada. Las variantes se
   * bloquean en orden de id (§8 #12) antes de leer el stock, así dos ventas a la vez no se cruzan.
   * La lista de precios sale de los medios: con crédito, toda la venta a precio tarjeta (§8 #7).
   */
  async create(dto: CreateSaleDto, actor: AuthUser): Promise<SaleView> {
    // Antes de bloquear stock: solo depende de los pagos (decisión de jazmin, HU-09).
    const methods = dto.payments.map((p) => p.method);
    if (new Set(methods).size !== methods.length) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'DUPLICATE_PAYMENT_METHOD',
        'Ese medio de pago ya está en la venta',
      );
    }
    const saleId = await this.prisma.$transaction(async (tx) => {
      const priceList = priceListFor(dto.payments);
      const priced = await priceLines(
        tx,
        dto.items,
        priceList,
        acceptsCashOnly(dto.payments),
        true,
      );

      // 4. Pagos que suman exacto el total (RF-24).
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
        data: {
          priceList,
          total,
          sellerId: actor.id,
          channel: dto.channel ?? SaleChannel.STORE,
          notes: dto.notes ?? null,
        },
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
          installments: p.installments ?? null,
          reference: p.reference ?? null,
        })),
      });
      for (const { variant, quantity } of priced) {
        // Condicional (stock sin carreras): con la fila bloqueada no debería fallar nunca.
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
          reason:
            dto.channel === SaleChannel.CORDOBA
              ? `Venta de Córdoba #${sale.id}`
              : `Venta #${sale.id}`,
          userId: actor.id,
          saleId: sale.id,
        })),
      });
      return sale.id;
    });
    return this.get(saleId);
  }

  /**
   * GET /sales (S3 §3.3, ampliado en S4 §3.3): las de un día o un rango en hora de Argentina, con filtros, la
   * más nueva primero, con las anuladas. Las dos ven las de todas (S4 §8 #9).
   */
  async list(query: ListSalesQuery): Promise<Page<SaleSummaryView>> {
    const { page, pageSize } = query;
    const where = salesWhere(query);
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

  /** GET /sales/summary (S4 §3.4): resumen de las ventas creadas ese día (RF-39). Para las dos. */
  async summary(query: DaySummaryQuery): Promise<DaySummaryView> {
    const date = query.date ?? todayInArgentina();
    const { gte, lt } = dayRange(date, date);
    const sales = await this.prisma.sale.findMany({
      where: { createdAt: { gte, lt } },
      select: {
        status: true,
        channel: true,
        total: true,
        payments: { select: { method: true, amount: true } },
      },
    });
    return daySummary(date, sales);
  }

  /**
   * GET /sales/monthly (S4 §3.5): los 12 meses del año, sin anuladas (RF-40). Solo la jefa. Trae también
   * diciembre del año anterior, para comparar enero.
   */
  async monthly(query: MonthlySalesQuery): Promise<MonthlySalesView> {
    const today = todayInArgentina();
    const year = query.year ?? currentYear();
    const sales = await this.prisma.sale.findMany({
      where: {
        status: SaleStatus.COMPLETED,
        createdAt: {
          gte: startOfDay(`${year - 1}-12-01`),
          lt: startOfDay(`${year + 1}-01-01`),
        },
      },
      select: {
        createdAt: true,
        channel: true,
        total: true,
        payments: { select: { method: true, amount: true } },
      },
    });
    return monthlySales(year, sales, today.slice(0, 7));
  }

  /** GET /sales/:id (§3.4). */
  /**
   * Anular (RF-25, contrato S3 §3.5): la venta entera (§8 #11), en una transacción. La venta no se borra
   * (RNF-09) y cada línea vuelve al stock con un SALE_VOID, aunque la variante esté dada de baja (§8 #10).
   */
  async voidSale(
    id: number,
    dto: VoidSaleDto,
    actor: AuthUser,
  ): Promise<SaleView> {
    await this.prisma.$transaction(async (tx) => {
      // Update condicional: con dos anulaciones a la vez, la segunda espera y no cambia nada (409).
      const { count } = await tx.sale.updateMany({
        where: { id, status: SaleStatus.COMPLETED },
        data: {
          status: SaleStatus.VOIDED,
          voidedAt: new Date(),
          voidedById: actor.id,
          voidReason: dto.reason,
        },
      });
      if (count === 0) {
        const exists = await tx.sale.findUnique({
          where: { id },
          select: { id: true },
        });
        throw exists
          ? new ApiException(
              HttpStatus.CONFLICT,
              'SALE_ALREADY_VOIDED',
              'Esa venta ya está anulada',
            )
          : new ApiException(
              HttpStatus.NOT_FOUND,
              'SALE_NOT_FOUND',
              'No existe esa venta',
            );
      }

      const items = await tx.saleItem.findMany({
        where: { saleId: id },
        select: { variantId: true, quantity: true },
        orderBy: { variantId: 'asc' },
      });
      const movements: Prisma.StockMovementCreateManyInput[] = [];
      // De a una y en orden de variante (como al vender), para leer el stock que quedó.
      for (const { variantId, quantity } of items) {
        const { stock } = await tx.productVariant.update({
          where: { id: variantId },
          data: { stock: { increment: quantity } },
          select: { stock: true },
        });
        movements.push({
          variantId,
          type: StockMovementType.SALE_VOID,
          quantity,
          stockAfter: stock,
          reason: `Anulación de la venta #${id}: ${dto.reason}`,
          userId: actor.id,
          saleId: id,
        });
      }
      await tx.stockMovement.createMany({ data: movements });
    });
    return this.get(id);
  }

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

type Db = Pick<PrismaService, '$queryRaw'>;

/**
 * Reglas 1 a 3 de §3.2 (más la de "solo contado" de S4 §3.11.1, entre la 2 y la 3) y el precio de cada
 * línea (§8 #1, #3 y #5; S4 §3.11.2). `cashOnlyAllowed`: si los medios aceptan prendas "solo contado". Con
 * `lock`, bloquea las variantes en orden de id dentro de la transacción (§8 #12). Una sola consulta trae
 * variante, prenda, precios por cantidad y talle.
 */
async function priceLines(
  db: Db,
  items: SaleItemInputDto[],
  priceList: PriceList,
  cashOnlyAllowed: boolean,
  lock: boolean,
) {
  const ids = [...new Set(items.map((i) => i.variantId))].sort((a, b) => a - b);
  const rows = await db.$queryRaw<SaleVariantRow[]>`
    SELECT v.id, v.stock, v.active, v.color,
           p.id AS "productId", p.code AS "productCode",
           p.active AS "productActive", p.name AS "productName",
           p.cash_price AS "cashPrice", p.card_price AS "cardPrice",
           p.promo_price AS "promoPrice", p.cash_only AS "cashOnly",
           COALESCE((
             SELECT json_agg(json_build_object(
               'quantity', q.quantity, 'totalPrice', q.total_price::text))
             FROM product_quantity_prices q
             WHERE q.product_id = p.id
           ), '[]'::json) AS "quantityPrices",
           s.id AS "sizeId", s.label AS "sizeLabel"
    FROM product_variants v
    JOIN products p ON p.id = v.product_id
    JOIN sizes s ON s.id = v.size_id
    WHERE v.id IN (${Prisma.join(ids)})
    ORDER BY v.id
    ${lock ? Prisma.sql`FOR UPDATE OF v` : Prisma.empty}`;
  const variants = new Map(
    rows.map((row): [number, SaleVariant] => [
      row.id,
      {
        ...row,
        quantityPrices: row.quantityPrices.map((q) => ({
          quantity: q.quantity,
          totalPrice: new Prisma.Decimal(q.totalPrice),
        })),
      },
    ]),
  );

  // 1. Variante existente, activa y de una prenda activa (RF-09).
  const lines = items.map((item) => {
    const variant = variants.get(item.variantId);
    if (!variant?.active || !variant.productActive) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VARIANT_NOT_AVAILABLE',
        'Esa prenda o talle ya no está disponible',
      );
    }
    return { quantity: item.quantity, variant };
  });
  // 2. La misma variante en dos líneas.
  if (ids.length !== items.length) {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'DUPLICATE_ITEM',
      'Esa prenda y talle ya están en la venta',
    );
  }
  // 2 bis. Una prenda "solo contado" se paga solo con efectivo o QR (S4 §3.11.1, CA-29.4).
  const notAllowed = cashOnlyAllowed
    ? null
    : cashOnlyError(lines.map((l) => l.variant));
  if (notAllowed) throw notAllowed;
  // 3. Stock suficiente (RF-22).
  for (const { variant, quantity } of lines) {
    if (variant.stock < quantity) throw insufficientStock(variant);
  }
  return priceItems(lines, priceList);
}

/** 409 INSUFFICIENT_STOCK: "No alcanza el stock de {prenda} talle {talle}{ color}: quedan {n}". */
function insufficientStock(variant: SaleVariant): ApiException {
  const color = variant.color === '' ? '' : ` ${variant.color}`;
  return new ApiException(
    HttpStatus.CONFLICT,
    'INSUFFICIENT_STOCK',
    `No alcanza el stock de ${variant.productName} talle ${variant.sizeLabel}${color}: quedan ${variant.stock}`,
  );
}

/**
 * Filtros de GET /sales (S4 §3.3). Sin `date` ni `from`/`to`: hoy. Con uno solo de `from`/`to`, el otro es
 * el mismo día. Una vendedora que no existe trae la página vacía (decisión de jazmin, HU-13).
 */
export function salesWhere(
  query: Pick<
    ListSalesQuery,
    'date' | 'from' | 'to' | 'sellerId' | 'method' | 'channel' | 'status'
  >,
  today = todayInArgentina(),
): Prisma.SaleWhereInput {
  const from = query.date ?? query.from ?? query.to ?? today;
  const to = query.date ?? query.to ?? query.from ?? today;
  const where: Prisma.SaleWhereInput = { createdAt: dayRange(from, to) };
  if (query.sellerId !== undefined) where.sellerId = query.sellerId;
  if (query.channel !== undefined) where.channel = query.channel;
  if (query.status !== undefined) where.status = query.status;
  // Al menos un pago con ese medio: un pago mixto entra por cualquiera de los suyos.
  if (query.method !== undefined) {
    where.payments = { some: { method: query.method } };
  }
  return where;
}

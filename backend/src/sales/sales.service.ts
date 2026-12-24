import { collect, enabled, reverseSale } from '../cash/cash.service.js';
import { validationError as invalidCash } from '../common/api-exception.js';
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
import type { CreateSaleDto } from './dto/create-sale.dto.js';
import type { PreviewSaleDto } from './dto/preview-sale.dto.js';
import type { DaySummaryQuery } from './dto/day-summary.query.js';
import type { ListSalesQuery } from './dto/list-sales.query.js';
import {
  currentYear,
  type MonthlySalesQuery,
} from './dto/monthly-sales.query.js';
import type { VoidSaleDto } from './dto/void-sale.dto.js';
import {
  checkStock,
  insufficientStock,
  loadLines,
  priceLines,
} from './price-lines.js';
import {
  acceptsCashOnly,
  cashOnlyError,
  installmentAmount,
  priceKinds,
  priceListFor,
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
import {
  quoteWithCredit,
  usableCredit,
  type UsableCredit,
} from './store-credit.js';
import { daySummary, type DaySummaryView } from './day-summary.js';
import {
  dailyTotals,
  type DayTotalView,
  monthlySales,
  type MonthlySalesView,
} from './month-summary.js';
import {
  legacyRange,
  type LegacySaleView,
  toLegacySaleView,
} from './legacy-sale-view.js';
import type { DailySalesQuery } from './dto/daily-sales.query.js';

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
    const credit =
      dto.storeCreditId === undefined
        ? null
        : await usableCredit(this.prisma, dto.storeCreditId);
    const { priceList, lines, total, used, amountDue } = await quoteSale(
      this.prisma,
      dto.items,
      dto.priceList,
      dto.priceList === PriceList.CASH,
      credit,
      false,
    );
    return {
      priceList,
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
      amountDue: amountDue.toNumber(),
      storeCredit: credit && {
        id: credit.id,
        holderName: credit.holderName,
        expiresOn: credit.expiresOn,
        available: credit.available.toNumber(),
        covered: total.sub(amountDue).toNumber(),
        used: used.toNumber(),
        remaining: credit.available.sub(used).toNumber(),
      },
      // En un pago mixto, la cuota es de lo que va con crédito (§8 #14).
      installmentAmount: dto.installments
        ? installmentAmount(
            dto.creditAmount === undefined
              ? amountDue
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
      if (
        enabled() &&
        dto.channel === 'CORDOBA' &&
        methods.some((m) => m !== 'TRANSFER')
      )
        throw invalidCash(['Córdoba se cobra por transferencia']);
      if (dto.storeCredit && dto.channel === SaleChannel.CORDOBA)
        throw invalidCash([
          'El saldo a favor se usa en el local, no en una venta de Córdoba',
        ]);
      // El saldo se bloquea antes que la caja y las variantes, y se mira recién cuando no es un reintento.
      const creditId = dto.storeCredit?.id;
      if (creditId !== undefined) {
        await tx.$queryRaw`SELECT id FROM store_credits WHERE id = ${creditId} FOR UPDATE`;
      }
      return collect(tx, actor, dto, 'SALE', async () => {
        const {
          priceList,
          lines: priced,
          total,
          used,
          amountDue,
        } = await quoteSale(
          tx,
          dto.items,
          priceListFor(dto.payments),
          acceptsCashOnly(dto.payments),
          creditId === undefined ? null : await usableCredit(tx, creditId),
          true,
        );
        if (dto.storeCredit && !used.equals(dto.storeCredit.amount)) {
          throw new ApiException(
            HttpStatus.CONFLICT,
            'STORE_CREDIT_CHANGED',
            'Cambió el saldo a favor o el total. Revisalos y volvé a confirmar',
          );
        }

        // 4. Pagos que suman exacto lo que no cubre el saldo (RF-24).
        const paid = sum(dto.payments.map((p) => new Prisma.Decimal(p.amount)));
        if (!paid.equals(amountDue)) {
          throw new ApiException(
            HttpStatus.BAD_REQUEST,
            'PAYMENTS_TOTAL_MISMATCH',
            `Los pagos tienen que sumar ${formatPesos(amountDue)}`,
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
        const kinds = priceKinds(priced, priceList);
        await tx.saleItem.createMany({
          data: priced.map((l, i) => ({
            saleId: sale.id,
            variantId: l.variant.id,
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            lineTotal: l.lineTotal,
            priceKind: kinds[i],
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
        if (creditId !== undefined) {
          await tx.storeCreditUse.create({
            data: { storeCreditId: creditId, saleId: sale.id, amount: used },
          });
        }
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
    const createdAt = { gte, lt };
    const [sales, exchanges, legacy, oldDebts] = await Promise.all([
      this.prisma.sale.findMany({
        where: { createdAt },
        select: {
          status: true,
          channel: true,
          total: true,
          payments: { select: { method: true, amount: true } },
        },
      }),
      this.exchangesIn(createdAt),
      this.legacyIn(date, date),
      this.oldDebtsIn(createdAt),
    ]);
    return daySummary(date, sales, exchanges, legacy, oldDebts);
  }

  /**
   * GET /sales/monthly (S4 §3.5): los 12 meses del año, sin anuladas (RF-40). Solo la jefa. Trae también
   * diciembre del año anterior, para comparar enero.
   */
  async monthly(query: MonthlySalesQuery): Promise<MonthlySalesView> {
    const today = todayInArgentina();
    const year = query.year ?? currentYear();
    const from = `${year - 1}-12-01`;
    const to = `${year}-12-31`;
    const data = await this.movements(from, to);
    return monthlySales(
      year,
      data.sales,
      data.exchanges,
      today.slice(0, 7),
      data.legacy,
      data.oldDebts,
    );
  }

  /** GET /sales/daily (HU-31): lo cobrado cada día de un mes, con la planilla. Solo la jefa. */
  async daily({ month }: DailySalesQuery): Promise<{
    month: string;
    days: DayTotalView[];
  }> {
    const [year, number] = month.split('-').map(Number);
    const last = new Date(Date.UTC(year, number, 0)).getUTCDate();
    const data = await this.movements(`${month}-01`, `${month}-${last}`);
    return {
      month,
      days: dailyTotals(data.sales, data.exchanges, data.legacy, data.oldDebts),
    };
  }

  /**
   * GET /sales/legacy (HU-31): las líneas de la planilla de esas fechas, con los filtros de Ventas. La planilla
   * no separa Córdoba ni tiene anuladas. La vendedora se busca por su nombre, como está escrito allá.
   */
  async legacy(query: ListSalesQuery): Promise<Page<LegacySaleView>> {
    const { page, pageSize } = query;
    const today = todayInArgentina();
    const from = query.date ?? query.from ?? query.to ?? today;
    const to = query.date ?? query.to ?? query.from ?? today;
    const empty = { items: [], total: 0, page, pageSize };
    if (
      query.channel === SaleChannel.CORDOBA ||
      query.status === SaleStatus.VOIDED
    )
      return empty;
    const where: Prisma.LegacySaleWhereInput = { date: legacyRange(from, to) };
    if (query.method !== undefined)
      where.payments = { some: { method: query.method } };
    if (query.sellerId !== undefined) {
      const seller = await this.prisma.user.findUnique({
        where: { id: query.sellerId },
        select: { name: true },
      });
      if (!seller) return empty;
      where.seller = {
        equals: seller.name.trim().split(/\s+/)[0],
        mode: 'insensitive',
      };
    }
    const [total, rows] = await Promise.all([
      this.prisma.legacySale.count({ where }),
      this.prisma.legacySale.findMany({
        where,
        include: { payments: { orderBy: { id: 'asc' } } },
        orderBy: [{ date: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { items: rows.map(toLegacySaleView), total, page, pageSize };
  }

  /** Todo lo que suma plata de `from` a `to` (aaaa-mm-dd), sin las ventas anuladas. */
  private async movements(from: string, to: string) {
    const createdAt = dayRange(from, to);
    const [sales, exchanges, legacy, oldDebts] = await Promise.all([
      this.prisma.sale.findMany({
        where: { status: SaleStatus.COMPLETED, createdAt },
        select: {
          createdAt: true,
          channel: true,
          total: true,
          payments: { select: { method: true, amount: true } },
        },
      }),
      this.exchangesIn(createdAt),
      this.legacyIn(from, to),
      this.oldDebtsIn(createdAt),
    ]);
    return { sales, exchanges, legacy, oldDebts };
  }

  private exchangesIn(createdAt: { gte: Date; lt: Date }) {
    return this.prisma.exchange.findMany({
      where: { createdAt },
      select: {
        createdAt: true,
        payments: { select: { method: true, amount: true } },
      },
    });
  }

  private async legacyIn(from: string, to: string) {
    const rows = await this.prisma.legacySale.findMany({
      where: { date: legacyRange(from, to) },
      select: {
        date: true,
        kind: true,
        quantity: true,
        payments: { select: { method: true, amount: true } },
      },
    });
    return rows.map(({ date, ...row }) => ({
      ...row,
      createdAt: startOfDay(date.toISOString().slice(0, 10)),
    }));
  }

  /** Pagos de cuentas y señas importadas: no generan una venta, se cuentan el día que se cobran (HU-31). */
  private oldDebtsIn(createdAt: { gte: Date; lt: Date }) {
    return this.prisma.reservationPayment.findMany({
      where: { createdAt, reservation: { legacyKey: { not: null } } },
      select: { createdAt: true, method: true, amount: true },
    });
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
  ): Promise<SaleView | { review: true }> {
    const review = await this.prisma.$transaction(async (tx) =>
      reverseSale(tx, actor, id, dto, async () => {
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

        // La venta ya quedó bloqueada por el update: un cambio a la vez espera, y después la ve anulada.
        if ((await tx.exchange.count({ where: { saleId: id } })) > 0) {
          throw new ApiException(
            HttpStatus.CONFLICT,
            'SALE_HAS_EXCHANGE',
            'Esa venta tiene un cambio y no se puede anular',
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
      }),
    );
    if (review) return { review: true };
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

/** Las líneas con su precio y cuánto se cobra. Con saldo a favor, las cuentas de contrato S5 §7.2. */
async function quoteSale(
  db: Prisma.TransactionClient,
  items: CreateSaleDto['items'],
  paymentList: PriceList,
  cashOnlyAllowed: boolean,
  credit: UsableCredit | null,
  lock: boolean,
) {
  if (!credit) {
    const lines = await priceLines(
      db,
      items,
      paymentList,
      cashOnlyAllowed,
      lock,
    );
    const total = sum(lines.map((l) => l.lineTotal));
    return {
      priceList: paymentList,
      lines,
      total,
      used: new Prisma.Decimal(0),
      amountDue: total,
    };
  }
  const lines = await loadLines(db, items, lock);
  const quote = quoteWithCredit(lines, credit, paymentList);
  // "Solo contado" solo importa si queda algo para cobrar, como en un cambio (§4.3).
  if (quote.amountDue.greaterThan(0) && !cashOnlyAllowed) {
    const error = cashOnlyError(lines.map((l) => l.variant));
    if (error) throw error;
  }
  checkStock(lines);
  return quote;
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

import { collect } from '../cash/cash.service.js';
import { createHash } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import {
  PriceList,
  Prisma,
  SaleChannel,
  SaleStatus,
  StockMovementType,
} from '@prisma/client';
import type { AuthUser } from '../auth/auth-user.js';
import {
  fromDateColumn,
  lastBusinessDay,
  toDateColumn,
} from '../closed-days/business-days.js';
import { ApiException, validationError } from '../common/api-exception.js';
import { dayRange, todayInArgentina } from '../common/date-range.js';
import { formatPesos } from '../common/money.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MAX_AMOUNT } from '../products/dto/create-product.dto.js';
import { likeText } from '../products/products.service.js';
import {
  checkStock,
  insufficientStock,
  loadLines,
  lockVariants,
} from '../sales/price-lines.js';
import {
  acceptsCashOnly,
  cashOnlyError,
  priceListFor,
  sum,
} from '../sales/pricing.js';
import type { Page } from '../sales/sales.service.js';
import { unspent, VALID_USES } from '../sales/store-credit.js';
import type {
  CreateExchangeDto,
  ExchangeInputDto,
} from './dto/exchange-input.dto.js';
import type {
  CandidatesQuery,
  ListExchangesQuery,
  ListStoreCreditsQuery,
} from './dto/list-exchanges.query.js';
import {
  type CandidateView,
  candidateStatus,
  EXCHANGE_INCLUDE,
  type ExchangePreviewView,
  type ExchangeVariantView,
  type ExchangeView,
  hasExchange,
  STORE_CREDIT_INCLUDE,
  type StoreCreditView,
  toExchangeView,
  toStoreCreditView,
  VARIANT_SELECT,
} from './exchange-view.js';
import { quoteExchange } from './quote.js';

type Db = Prisma.TransactionClient;

interface ReturnLine {
  saleItemId: number | null;
  variant: ExchangeVariantView;
  quantity: number;
  unitPrice: Prisma.Decimal;
}

const notAllowed = () =>
  new ApiException(
    HttpStatus.BAD_REQUEST,
    'EXCHANGE_NOT_ALLOWED',
    'Esa prenda no tiene cambio',
  );

const hasDuplicates = (ids: (number | undefined)[]) =>
  new Set(ids).size !== ids.length;

/** Las palabras de una búsqueda, sin mayúsculas ni tildes: "Maria" encuentra a "María". */
const words = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

/** Cambios, devoluciones y saldos a favor (HU-26, RF-42, RF-43, RF-48; contrato S5). */
@Injectable()
export class ExchangesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Cada palabra tiene que estar en la prenda o en el nombre de la clienta (§3.2). */
  private async matching(q: string): Promise<Prisma.SaleItemWhereInput[]> {
    const typed = q.split(/\s+/).filter(Boolean);
    if (typed.length === 0) return [];
    const customers = await this.prisma.customer.findMany({
      select: { id: true, name: true },
    });
    return typed.map((word) => {
      const contains = {
        contains: likeText(word),
        mode: 'insensitive' as const,
      };
      const [plain = ''] = words(word);
      const ids = customers
        .filter((c) => plain && words(c.name).join(' ').includes(plain))
        .map((c) => c.id);
      return {
        OR: [
          { variant: { color: contains } },
          { variant: { product: { name: contains } } },
          { variant: { product: { code: contains } } },
          { sale: { reservation: { customerId: { in: ids } } } },
        ],
      };
    });
  }

  /** GET /exchanges/candidates (§3.2): también las que no tienen cambio, con el motivo. */
  async candidates(query: CandidatesQuery): Promise<Page<CandidateView>> {
    const { page, pageSize } = query;
    const where: Prisma.SaleItemWhereInput = {
      sale: {
        status: SaleStatus.COMPLETED,
        channel: SaleChannel.STORE,
        ...(query.date && { createdAt: dayRange(query.date, query.date) }),
      },
      AND: await this.matching(query.q ?? ''),
    };
    const [total, rows, closed] = await Promise.all([
      this.prisma.saleItem.count({ where }),
      this.prisma.saleItem.findMany({
        where,
        select: {
          id: true,
          saleId: true,
          quantity: true,
          unitPrice: true,
          priceKind: true,
          sale: {
            select: {
              createdAt: true,
              reservation: { select: { customer: { select: { name: true } } } },
            },
          },
          variant: { select: VARIANT_SELECT },
          exchangeReturns: { select: { quantity: true } },
        },
        orderBy: [{ sale: { createdAt: 'desc' } }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      closedDays(this.prisma),
    ]);
    const today = todayInArgentina();
    const items = rows.map((row): CandidateView => {
      const remaining =
        row.quantity -
        row.exchangeReturns.reduce((acc, r) => acc + r.quantity, 0);
      const { priceKind } = row;
      const lastDay = lastBusinessDay(
        todayInArgentina(row.sale.createdAt),
        closed,
      );
      return {
        saleId: row.saleId,
        saleItemId: row.id,
        createdAt: row.sale.createdAt.toISOString(),
        customerName: row.sale.reservation?.customer.name ?? null,
        variant: row.variant,
        quantity: row.quantity,
        remainingQuantity: remaining,
        unitPrice: row.unitPrice.toNumber(),
        priceKind,
        lastDay,
        status: candidateStatus({ priceKind, remaining, lastDay }, today),
      };
    });
    return { items, total, page, pageSize };
  }

  /** POST /exchanges/preview (§3.3): la cuenta, sin guardar ni reservar stock. */
  async preview(dto: ExchangeInputDto): Promise<ExchangePreviewView> {
    checkDuplicates(dto);
    const { returns, quote } = await prepare(
      this.prisma,
      dto,
      dto.priceList === PriceList.CASH,
    );
    return {
      saleId: dto.saleId,
      priceList: quote.priceList,
      returns: returns.map((r) => ({
        saleItemId: r.saleItemId,
        variant: r.variant,
        quantity: r.quantity,
        unitPrice: r.unitPrice.toNumber(),
        lineTotal: r.unitPrice.mul(r.quantity).toNumber(),
      })),
      deliveries: quote.deliveries.map(({ variant: v, ...line }) => ({
        variant: {
          id: v.id,
          color: v.color,
          product: {
            id: v.productId,
            code: v.productCode,
            name: v.productName,
          },
          size: { id: v.sizeId, label: v.sizeLabel },
        },
        quantity: line.quantity,
        unitPrice: line.unitPrice.toNumber(),
        lineTotal: line.lineTotal.toNumber(),
        available: v.stock,
      })),
      returnedTotal: quote.returnedTotal.toNumber(),
      deliveredTotal: quote.deliveredTotal.toNumber(),
      amountDue: quote.amountDue.toNumber(),
      creditToIssue: quote.creditToIssue.toNumber(),
    };
  }

  /**
   * POST /exchanges (§3.4). Todo en una transacción (RNF-08). Bloquea la venta y después las variantes en
   * orden de id: así no se cruza con una venta, una anulación ni otro cambio. Recién con todo bloqueado mira
   * si el pedido es un reintento.
   */
  async create(dto: CreateExchangeDto, actor: AuthUser): Promise<ExchangeView> {
    const requestHash = hashOf(dto);
    try {
      const id = await this.prisma.$transaction(async (tx) => {
        return collect(tx, actor, dto, 'EXCHANGE', async () => {
          await lockForExchange(tx, dto);
          const previous = await findRequest(
            tx,
            dto.requestId,
            requestHash,
            actor,
          );
          return previous ?? (await save(tx, dto, requestHash, actor));
        });
      });
      return await this.get(id);
    } catch (error) {
      // Dos pedidos a la vez con el mismo requestId que no compartían ningún bloqueo.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const id = await findRequest(
          this.prisma,
          dto.requestId,
          requestHash,
          actor,
        );
        if (id !== null) return this.get(id);
      }
      throw error;
    }
  }

  /** GET /exchanges/:id (§3.5). */
  async get(id: number): Promise<ExchangeView> {
    const row = await this.prisma.exchange.findUnique({
      where: { id },
      include: EXCHANGE_INCLUDE,
    });
    if (!row) {
      throw new ApiException(
        HttpStatus.NOT_FOUND,
        'EXCHANGE_NOT_FOUND',
        'No existe ese cambio',
      );
    }
    return toExchangeView(row);
  }

  /** GET /exchanges (§3.5): para que la jefa revise los que no tienen venta. */
  async list(query: ListExchangesQuery): Promise<Page<ExchangeView>> {
    const { page, pageSize } = query;
    const where = query.unlinked ? { saleId: null } : {};
    const [total, rows] = await Promise.all([
      this.prisma.exchange.count({ where }),
      this.prisma.exchange.findMany({
        where,
        include: EXCHANGE_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { items: rows.map(toExchangeView), total, page, pageSize };
  }

  /** GET /store-credits (§3.6): por el nombre de la clienta, el más nuevo primero. */
  async storeCredits(
    query: ListStoreCreditsQuery,
    actor: AuthUser,
  ): Promise<Page<StoreCreditView>> {
    const { page, pageSize } = query;
    const wanted = words(query.q);
    const all = await this.prisma.storeCredit.findMany({
      where: query.usable
        ? { expiresOn: { gte: toDateColumn(todayInArgentina()) } }
        : {},
      select: {
        id: true,
        holderName: true,
        originalAmount: true,
        uses: VALID_USES,
      },
      orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }],
    });
    const ids = all
      .filter((c) => {
        if (query.usable && unspent(c).lessThanOrEqualTo(0)) return false;
        const name = words(c.holderName).join(' ');
        return wanted.every((w) => name.includes(w));
      })
      .map((c) => c.id);
    const rows = await this.prisma.storeCredit.findMany({
      where: { id: { in: ids.slice((page - 1) * pageSize, page * pageSize) } },
      include: STORE_CREDIT_INCLUDE,
      orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }],
    });
    const today = todayInArgentina();
    return {
      items: rows.map((row) => toStoreCreditView(row, actor.role, today)),
      total: ids.length,
      page,
      pageSize,
    };
  }

  /** GET /store-credits/:id (§3.6): el enlace del detalle de un cambio. */
  async storeCredit(id: number, actor: AuthUser): Promise<StoreCreditView> {
    const row = await this.prisma.storeCredit.findUnique({
      where: { id },
      include: STORE_CREDIT_INCLUDE,
    });
    if (!row) {
      throw new ApiException(
        HttpStatus.NOT_FOUND,
        'STORE_CREDIT_NOT_FOUND',
        'No existe ese saldo a favor',
      );
    }
    return toStoreCreditView(row, actor.role, todayInArgentina());
  }
}

async function closedDays(db: Pick<Db, 'closedDay'>): Promise<Set<string>> {
  const rows = await db.closedDay.findMany({ select: { date: true } });
  return new Set(rows.map((r) => fromDateColumn(r.date)));
}

/** §3.3 #1: la misma línea o variante dos veces en una lista. */
function checkDuplicates(dto: ExchangeInputDto) {
  if (
    hasDuplicates(dto.returns.map((r) => r.saleItemId ?? r.variantId)) ||
    hasDuplicates(dto.deliveries.map((d) => d.variantId))
  ) {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'DUPLICATE_ITEM',
      'Esa prenda y talle ya están en el cambio',
    );
  }
}

/** Lo que devuelve, con los controles de una venta identificada (§3.3 #2 a #5). */
async function returnsFromSale(db: Db, saleId: number, dto: ExchangeInputDto) {
  const sale = await db.sale.findUnique({
    where: { id: saleId },
    select: { status: true, channel: true, createdAt: true, priceList: true },
  });
  if (!sale) {
    throw new ApiException(
      HttpStatus.NOT_FOUND,
      'SALE_NOT_FOUND',
      'No existe esa venta',
    );
  }
  if (sale.status === SaleStatus.VOIDED) {
    throw new ApiException(
      HttpStatus.CONFLICT,
      'SALE_ALREADY_VOIDED',
      'Esa venta ya está anulada',
    );
  }
  const rows = await db.saleItem.findMany({
    where: { saleId, id: { in: dto.returns.map((r) => r.saleItemId!) } },
    select: {
      id: true,
      quantity: true,
      unitPrice: true,
      priceKind: true,
      variant: { select: VARIANT_SELECT },
      exchangeReturns: { select: { quantity: true } },
    },
  });
  if (
    sale.channel !== SaleChannel.STORE ||
    rows.length !== dto.returns.length ||
    !rows.every((r) => hasExchange(r.priceKind))
  ) {
    throw notAllowed();
  }
  const lastDay = lastBusinessDay(
    todayInArgentina(sale.createdAt),
    await closedDays(db),
  );
  if (todayInArgentina() > lastDay) {
    throw new ApiException(
      HttpStatus.CONFLICT,
      'EXCHANGE_EXPIRED',
      `El plazo para cambiar venció el ${lastDay.split('-').reverse().join('/')}`,
    );
  }
  const returns = dto.returns.map(({ saleItemId, quantity }): ReturnLine => {
    const row = rows.find((r) => r.id === saleItemId)!;
    const exchanged = row.exchangeReturns.reduce((a, r) => a + r.quantity, 0);
    if (quantity > row.quantity - exchanged) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'RETURN_QUANTITY_EXCEEDED',
        'Esa prenda ya se cambió o la cantidad es mayor a la comprada',
      );
    }
    const { id, variant, unitPrice } = row;
    return { saleItemId: id, variant, quantity, unitPrice };
  });
  return { returns, originalList: sale.priceList };
}

/** Sin venta (§3.3 #6): la prenda tiene que existir y no ser "solo contado"; lo demás lo revisa la jefa. */
async function returnsWithoutSale(db: Db, dto: ExchangeInputDto) {
  const rows = await db.productVariant.findMany({
    where: { id: { in: dto.returns.map((r) => r.variantId!) } },
    select: {
      ...VARIANT_SELECT,
      product: { select: { id: true, code: true, name: true, cashOnly: true } },
    },
  });
  if (rows.length !== dto.returns.length) {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'VARIANT_NOT_AVAILABLE',
      'Esa prenda o talle ya no está disponible',
    );
  }
  if (rows.some((r) => r.product.cashOnly)) throw notAllowed();
  const returns = dto.returns.map((r): ReturnLine => {
    const { product, ...variant } = rows.find((v) => v.id === r.variantId)!;
    const { id, code, name } = product;
    return {
      saleItemId: null,
      variant: { ...variant, product: { id, code, name } },
      quantity: r.quantity,
      unitPrice: new Prisma.Decimal(r.recognizedUnitPrice!),
    };
  });
  return { returns, originalList: PriceList.CASH };
}

/** Los controles de §3.3 y la cuenta de §4. La usan la cotización y el alta (que ya tiene todo bloqueado). */
async function prepare(
  db: Db,
  dto: ExchangeInputDto,
  cashOnlyAllowed: boolean,
) {
  const { returns, originalList } =
    dto.saleId === null
      ? await returnsWithoutSale(db, dto)
      : await returnsFromSale(db, dto.saleId, dto);
  const returnedIds = new Set(returns.map((r) => r.variant.id));
  if (dto.deliveries.some((d) => returnedIds.has(d.variantId))) {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'SAME_VARIANT',
      'Devuelve y lleva la misma prenda y talle',
    );
  }
  const deliveries =
    dto.deliveries.length === 0
      ? []
      : await loadLines(db, dto.deliveries, false);
  const quote = quoteExchange(
    returns.map((r) => ({
      productId: r.variant.product.id,
      quantity: r.quantity,
      unitPrice: r.unitPrice,
    })),
    deliveries,
    originalList,
    dto.priceList,
  );
  // Los importes entran en Decimal(12,2).
  if (
    quote.returnedTotal.greaterThan(MAX_AMOUNT) ||
    quote.deliveredTotal.greaterThan(MAX_AMOUNT)
  ) {
    throw validationError(['El monto es demasiado grande']);
  }
  // "Solo contado" solo importa si hay algo para cobrar (§4.3).
  if (quote.amountDue.greaterThan(0) && !cashOnlyAllowed) {
    const error = cashOnlyError(deliveries.map((l) => l.variant));
    if (error) throw error;
  }
  checkStock(deliveries);
  return { returns, quote };
}

/** La venta primero y las variantes después, en orden de id: el mismo orden que la venta y la anulación. */
async function lockForExchange(tx: Db, dto: ExchangeInputDto) {
  const variantIds = dto.deliveries.map((d) => d.variantId);
  if (dto.saleId === null) {
    variantIds.push(...dto.returns.map((r) => r.variantId!));
  } else {
    await tx.$queryRaw`SELECT id FROM sales WHERE id = ${dto.saleId} FOR UPDATE`;
    const items = await tx.saleItem.findMany({
      where: {
        saleId: dto.saleId,
        id: { in: dto.returns.map((r) => r.saleItemId!) },
      },
      select: { variantId: true },
    });
    variantIds.push(...items.map((i) => i.variantId));
  }
  await lockVariants(tx, variantIds);
}

/** Huella del pedido, con los campos en un orden fijo. */
function hashOf(dto: CreateExchangeDto): string {
  const content = [
    ...(dto.cashSessionId === undefined ? [] : [dto.cashSessionId]),
    dto.saleId,
    dto.returns.map((r) => [
      r.saleItemId,
      r.variantId,
      r.quantity,
      r.recognizedUnitPrice,
    ]),
    dto.deliveries.map((d) => [d.variantId, d.quantity]),
    dto.priceList,
    dto.reason,
    dto.amountDue,
    dto.creditToIssue,
    dto.payments.map((p) => [
      p.method,
      p.amount,
      p.installments ?? null,
      p.reference ?? null,
    ]),
    // Sin saldo, `holder` se ignora: tampoco cuenta para comparar.
    dto.creditToIssue > 0 ? [dto.holder?.name, dto.holder?.phone] : null,
  ];
  return createHash('sha256').update(JSON.stringify(content)).digest('hex');
}

/** El cambio que ya se hizo con ese requestId, o null. Si el pedido es otro, 409 (§3.4). */
async function findRequest(
  db: Pick<Db, 'exchange'>,
  requestId: string,
  requestHash: string,
  actor: AuthUser,
): Promise<number | null> {
  const previous = await db.exchange.findUnique({
    where: { requestId },
    select: { id: true, userId: true, requestHash: true },
  });
  if (!previous) return null;
  if (previous.userId !== actor.id || previous.requestHash !== requestHash) {
    throw new ApiException(
      HttpStatus.CONFLICT,
      'REQUEST_ID_REUSED',
      'Ese pedido ya se usó con otros datos',
    );
  }
  return previous.id;
}

/** Los pagos cubren exacto la diferencia y son coherentes con la lista (§3.4). */
function checkPayments(
  { payments }: CreateExchangeDto,
  amountDue: Prisma.Decimal,
  priceList: PriceList | null,
) {
  if (amountDue.greaterThan(0)) {
    if (payments.length === 0) {
      throw validationError(['Elegí el medio de pago']);
    }
    if (priceListFor(payments) !== priceList) {
      throw validationError(['Los pagos no coinciden con la lista de precios']);
    }
  }
  const paid = sum(payments.map((p) => new Prisma.Decimal(p.amount)));
  if (!paid.equals(amountDue)) {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'PAYMENTS_TOTAL_MISMATCH',
      `Los pagos tienen que sumar ${formatPesos(amountDue)}`,
    );
  }
}

/** Guarda el cambio con todo bloqueado. Devuelve su id. */
async function save(
  tx: Db,
  dto: CreateExchangeDto,
  requestHash: string,
  actor: AuthUser,
): Promise<number> {
  checkDuplicates(dto);
  if (new Set(dto.payments.map((p) => p.method)).size !== dto.payments.length) {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'DUPLICATE_PAYMENT_METHOD',
      'Ese medio de pago ya está en el cambio',
    );
  }
  const { returns, quote } = await prepare(
    tx,
    dto,
    dto.priceList === PriceList.CASH && acceptsCashOnly(dto.payments),
  );
  if (
    !quote.amountDue.equals(dto.amountDue) ||
    !quote.creditToIssue.equals(dto.creditToIssue)
  ) {
    throw new ApiException(
      HttpStatus.CONFLICT,
      'EXCHANGE_QUOTE_CHANGED',
      'Cambiaron los importes. Revisalos y volvé a confirmar',
    );
  }
  checkPayments(dto, quote.amountDue, quote.priceList);

  const { id: exchangeId } = await tx.exchange.create({
    data: {
      saleId: dto.saleId,
      userId: actor.id,
      reason: dto.reason,
      priceList: quote.priceList,
      returnedTotal: quote.returnedTotal,
      deliveredTotal: quote.deliveredTotal,
      requestId: dto.requestId,
      requestHash,
    },
    select: { id: true },
  });
  await tx.exchangeReturn.createMany({
    data: returns.map((r) => ({
      exchangeId,
      saleItemId: r.saleItemId,
      variantId: r.variant.id,
      quantity: r.quantity,
      unitPrice: r.unitPrice,
      lineTotal: r.unitPrice.mul(r.quantity),
    })),
  });
  await tx.exchangeDelivery.createMany({
    data: quote.deliveries.map((d) => ({
      exchangeId,
      variantId: d.variant.id,
      quantity: d.quantity,
      unitPrice: d.unitPrice,
      lineTotal: d.lineTotal,
    })),
  });
  await tx.exchangePayment.createMany({
    data: dto.payments.map((p) => ({
      exchangeId,
      method: p.method,
      amount: new Prisma.Decimal(p.amount),
      installments: p.installments ?? null,
      reference: p.reference ?? null,
    })),
  });
  if (quote.creditToIssue.greaterThan(0)) {
    await tx.storeCredit.create({
      data: {
        exchangeId,
        holderName: dto.holder!.name,
        holderPhone: dto.holder!.phone,
        originalAmount: quote.creditToIssue,
        expiresOn: toDateColumn(
          lastBusinessDay(todayInArgentina(), await closedDays(tx)),
        ),
        issuedById: actor.id,
      },
    });
  }

  // Stock y movimientos (RF-14, CA-26.5). Nada de esto se repite: cada variante está una sola vez.
  const movement = {
    reason: `Cambio #${exchangeId}: ${dto.reason}`,
    exchangeId,
  };
  for (const { variant, quantity } of returns) {
    const { stock } = await tx.productVariant.update({
      where: { id: variant.id },
      data: { stock: { increment: quantity } },
      select: { stock: true },
    });
    await tx.stockMovement.create({
      data: {
        ...movement,
        variantId: variant.id,
        type: StockMovementType.EXCHANGE_RETURN,
        quantity,
        stockAfter: stock,
        userId: actor.id,
      },
    });
  }
  for (const { variant, quantity } of quote.deliveries) {
    // Condicional (stock sin carreras): con la fila bloqueada no debería fallar nunca.
    const { count } = await tx.productVariant.updateMany({
      where: { id: variant.id, stock: { gte: quantity } },
      data: { stock: { decrement: quantity } },
    });
    if (count === 0) throw insufficientStock(variant);
    await tx.stockMovement.create({
      data: {
        ...movement,
        variantId: variant.id,
        type: StockMovementType.EXCHANGE_DELIVERY,
        quantity: -quantity,
        stockAfter: variant.stock - quantity,
        userId: actor.id,
      },
    });
  }
  return exchangeId;
}

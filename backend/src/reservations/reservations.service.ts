import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ApiException, validationError } from '../common/api-exception.js';
import { todayInArgentina } from '../common/date-range.js';
import {
  fromDateColumn,
  toDateColumn,
  lastBusinessDay,
} from '../closed-days/business-days.js';
import { enabled, request } from '../cash/cash.service.js';
import {
  balance,
  current,
  checkLimit,
  lock,
  type Tx,
} from '../cash/reserve.service.js';
import type {
  QuoteDto,
  PaymentDto,
  BookingDto,
  CancelDto,
  CustomerDto,
} from './reservations.dto.js';

export const reservationsEnabled = () =>
  enabled() && process.env.RESERVATIONS_ENABLED === 'true';
function active() {
  if (!reservationsEnabled())
    throw new ApiException(
      404,
      'NOT_FOUND',
      'Señas todavía no está habilitado',
    );
}
function invalid(message: string): never {
  throw validationError([message]);
}
function stock(): never {
  throw new ApiException(
    409,
    'INSUFFICIENT_STOCK',
    'No hay stock suficiente para apartar esa prenda',
  );
}
async function quote(tx: Tx, dto: QuoteDto, freeze = false) {
  const ids = dto.items.map((i) => i.variantId);
  if (new Set(ids).size !== ids.length)
    invalid('Sumá las unidades de cada variante en una sola línea');
  if (freeze) {
    await tx.$queryRaw`SELECT id FROM products WHERE id IN (SELECT product_id FROM product_variants WHERE id IN (${Prisma.join(ids)})) ORDER BY id FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM product_variants WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
  }
  const rows = await tx.productVariant.findMany({
    where: { id: { in: ids }, active: true, product: { active: true } },
    include: { product: true, size: true },
  });
  let total = new Prisma.Decimal(0);
  const lines = dto.items.map((i) => {
    const v = rows.find((r) => r.id === i.variantId);
    if (!v || v.stock < i.quantity) stock();
    const unitPrice = v.product.cashPrice;
    total = total.plus(unitPrice.mul(i.quantity));
    return {
      ...i,
      unitPrice,
      label: [v.product.code, v.product.name, v.size.label, v.color]
        .filter(Boolean)
        .join(' · '),
    };
  });
  checkLimit(total);
  return { lines, total };
}
async function pending(tx: Tx, id: number) {
  const r = await tx.reservation.findUnique({
    where: { id },
    include: { items: true, customer: true },
  });
  if (!r || r.status !== 'PENDING')
    invalid('La operación ya no está pendiente. Actualizá la lista.');
  return r;
}
async function pay(tx: Tx, user: AuthUser, id: number, dto: PaymentDto) {
  const r = await pending(tx, id);
  const p = dto.payment;
  if (Array.isArray(p) || !p.method || !p.amount) invalid('Revisá el abono');
  const paid = r.paid.plus(p.amount);
  if (paid.gt(r.total)) invalid('El abono supera el saldo pendiente');
  const payment = await tx.reservationPayment.create({
    data: {
      reservationId: id,
      userId: user.id,
      amount: p.amount,
      method: p.method,
      installments: p.installments,
    },
  });
  if (p.method === 'CASH') {
    const s = await current(tx, dto.cashSessionId);
    checkLimit((await balance(tx, s)).plus(p.amount));
    await tx.cashMovement.create({
      data: {
        kind: 'RESERVATION',
        reservationPaymentId: payment.id,
        createdById: user.id,
        destination: 'DRAWER',
        amount: p.amount,
        sessionId: s.id,
        reason:
          (r.kind === 'ACCOUNT' ? 'Abono de cuenta #' : 'Abono de seña #') + id,
      },
    });
  }
  const done = paid.eq(r.total);
  let saleId: number | undefined;
  if (done && !r.legacyKey && r.kind === 'RESERVATION') {
    const all = await tx.reservationPayment.findMany({
      where: { reservationId: id },
      orderBy: { id: 'asc' },
    });
    const sale = await tx.sale.create({
      data: {
        sellerId: user.id,
        priceList: 'CASH',
        total: r.total,
        notes: 'Seña #' + id,
        items: {
          create: r.items.map((i) => ({
            variantId: i.variantId,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            lineTotal: i.unitPrice.mul(i.quantity),
            priceKind: 'REGULAR',
          })),
        },
        payments: {
          create: all.map((a) => ({
            amount: a.amount,
            method: a.method,
            installments: a.installments,
            reference: 'Abono #' + a.id,
          })),
        },
      },
    });
    saleId = sale.id;
  }
  const result = await tx.reservation.update({
    where: { id },
    data: { paid, status: done ? 'PAID' : 'PENDING', saleId },
  });
  return {
    id,
    status: result.status,
    saleId: result.saleId,
    balance: r.total.minus(paid).toNumber(),
  };
}

@Injectable()
export class ReservationsService {
  constructor(private readonly db: PrismaService) {}
  customers(q = '') {
    active();
    return this.db.customer.findMany({
      where: {
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { phone: { contains: q } },
        ],
      },
      orderBy: { name: 'asc' },
    });
  }
  async list() {
    active();
    const rows = await this.db.reservation.findMany({
      include: {
        customer: true,
        credit: { select: { id: true, expiresOn: true } },
        payments: { orderBy: { id: 'asc' } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map((r) => ({
      id: r.id,
      customer: r.customer,
      description: r.description,
      kind: r.kind,
      status: r.status,
      createdAt: r.createdAt,
      total: r.total.toNumber(),
      paid: r.paid.toNumber(),
      balance: r.status === 'PENDING' ? r.total.minus(r.paid).toNumber() : 0,
      legacy: !!r.legacyKey,
      originalPayments:
        (r.legacyData as Prisma.JsonObject | null)?.payments ?? null,
      saleId: r.saleId,
      credit: r.credit
        ? { id: r.credit.id, expiresOn: fromDateColumn(r.credit.expiresOn) }
        : null,
      payments: r.payments.map((p) => ({
        id: p.id,
        method: p.method,
        amount: p.amount.toNumber(),
        createdAt: p.createdAt,
        installments: p.installments,
      })),
    }));
  }
  async preview(dto: QuoteDto) {
    active();
    const q = await quote(this.db, dto);
    return {
      total: q.total.toNumber(),
      lines: q.lines.map((i) => ({ ...i, unitPrice: i.unitPrice.toNumber() })),
    };
  }
  private run(
    user: AuthUser,
    dto: { requestId: string },
    path: string,
    fn: (tx: Tx) => Promise<object>,
  ) {
    active();
    return this.db.$transaction(
      async (tx) => {
        await lock(tx);
        return request(tx, user, 'reservations/' + path, dto, () => fn(tx));
      },
      { timeout: 15000 },
    );
  }
  customer(user: AuthUser, dto: CustomerDto) {
    return this.run(user, dto, 'customer', (tx) =>
      tx.customer.create({ data: { name: dto.name, phone: dto.phone } }),
    );
  }
  create(user: AuthUser, dto: BookingDto) {
    return this.run(user, dto, 'create', async (tx) => {
      const customer = await tx.customer.findUnique({
        where: { id: dto.customerId },
      });
      if (!customer || !customer.phone)
        invalid('Elegí una clienta con teléfono');
      const q = await quote(tx, dto, true);
      if (!q.total.eq(dto.total))
        invalid('Cambió el precio. Revisá el total de la seña.');
      const r = await tx.reservation.create({
        data: {
          customerId: customer.id,
          total: q.total,
          paid: 0,
          createdById: user.id,
          description: q.lines
            .map((l) => l.quantity + ' × ' + l.label)
            .join(' / '),
          items: {
            create: q.lines.map((i) => ({
              variantId: i.variantId,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
            })),
          },
        },
      });
      for (const i of q.lines) {
        const v = await tx.productVariant.update({
          where: { id: i.variantId },
          data: { stock: { decrement: i.quantity } },
        });
        await tx.stockMovement.create({
          data: {
            variantId: v.id,
            reservationId: r.id,
            type: 'RESERVATION',
            quantity: -i.quantity,
            stockAfter: v.stock,
            userId: user.id,
            reason: 'Seña #' + r.id,
          },
        });
      }
      return pay(tx, user, r.id, dto);
    });
  }
  payment(user: AuthUser, id: number, dto: PaymentDto) {
    return this.run(user, dto, id + '/payments', (tx) =>
      pay(tx, user, id, dto),
    );
  }
  cancel(user: AuthUser, id: number, dto: CancelDto) {
    return this.run(user, dto, id + '/cancel', async (tx) => {
      const r = await pending(tx, id);
      if (r.kind !== 'RESERVATION') invalid('Solo podés cancelar una seña');
      for (const i of r.items.sort((a, b) => a.variantId - b.variantId)) {
        const v = await tx.productVariant.update({
          where: { id: i.variantId },
          data: { stock: { increment: i.quantity } },
        });
        await tx.stockMovement.create({
          data: {
            variantId: v.id,
            reservationId: id,
            type: 'RESERVATION_RELEASE',
            quantity: i.quantity,
            stockAfter: v.stock,
            userId: user.id,
            reason: 'Seña #' + id + ' · ' + dto.reason,
          },
        });
      }
      const closed = new Set(
        (await tx.closedDay.findMany()).map((d) => fromDateColumn(d.date)),
      );
      const expiresOn = lastBusinessDay(todayInArgentina(), closed);
      const credit = r.paid.gt(0)
        ? await tx.storeCredit.create({
            data: {
              reservationId: id,
              holderName: r.customer.name,
              holderPhone: r.customer.phone ?? '',
              issuedById: user.id,
              originalAmount: r.paid,
              expiresOn: toDateColumn(expiresOn),
            },
          })
        : null;
      await tx.reservation.update({
        where: { id },
        data: { status: 'CANCELLED', cancelReason: dto.reason },
      });
      return {
        id,
        status: 'CANCELLED',
        creditId: credit?.id ?? null,
        expiresOn: credit ? expiresOn : null,
      };
    });
  }
}

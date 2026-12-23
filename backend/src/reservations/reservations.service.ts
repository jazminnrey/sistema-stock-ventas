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
import type { RequestDto } from '../cash/cash.dto.js';
import {
  balance,
  current,
  checkLimit,
  lock,
  owner,
  type Tx,
} from '../cash/reserve.service.js';
import { cashOnlyError } from '../sales/pricing.js';
import type {
  QuoteDto,
  PaymentDto,
  BookingDto,
  CancelDto,
  CustomerDto,
  UpdateCustomerDto,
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
function notFound(): never {
  throw new ApiException(404, 'NOT_FOUND', 'No encontramos esa clienta');
}
/**
 * Precio de cada línea. Seña: efectivo sin promo. Cuenta (fiado): tarjeta normal, sin promo ni precios por
 * cantidad (RF-18); una prenda "solo contado" no se anota a cuenta.
 */
async function quote(tx: Tx, dto: QuoteDto, freeze = false) {
  const account = dto.kind === 'ACCOUNT';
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
    if (account && (v.product.cashOnly || !v.product.cardPrice))
      throw cashOnlyError([{ cashOnly: true, productName: v.product.name }])!;
    const unitPrice = account ? v.product.cardPrice! : v.product.cashPrice;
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
  // Seña o cuenta nueva saldada: se registra la venta por el total, sin volver a mover stock ni caja.
  const account = r.kind === 'ACCOUNT';
  if (done && !r.legacyKey && (r.kind === 'RESERVATION' || account)) {
    const all = await tx.reservationPayment.findMany({
      where: { reservationId: id },
      orderBy: { id: 'asc' },
    });
    const sale = await tx.sale.create({
      data: {
        sellerId: user.id,
        priceList: account ? 'CARD' : 'CASH',
        total: r.total,
        notes: (account ? 'Venta a cuenta #' : 'Seña #') + id,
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
    data: {
      paid,
      status: done ? 'PAID' : 'PENDING',
      saleId,
      // Al saldarse, la seña se entrega (si no se entregó antes).
      ...(done &&
        r.kind === 'RESERVATION' &&
        !r.deliveredAt && {
          deliveredAt: new Date(),
          deliveredById: user.id,
        }),
    },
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
  async list(where: Prisma.ReservationWhereInput = {}) {
    active();
    const rows = await this.db.reservation.findMany({
      where,
      include: {
        customer: true,
        deliveredBy: { select: { id: true, name: true } },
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
      deliveredAt: r.deliveredAt,
      deliveredBy: r.deliveredBy,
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
      tx.customer.create({
        data: { name: dto.name, phone: dto.phone ?? null },
      }),
    );
  }
  /** Ficha: datos, deuda (suma de cuentas pendientes) y sus señas y cuentas (HU-19, RF-29). */
  async customerDetail(id: number) {
    active();
    const c = await this.db.customer.findUnique({ where: { id } });
    if (!c) notFound();
    const records = await this.list({ customerId: id });
    const debt = records
      .filter((r) => r.kind === 'ACCOUNT' && r.status === 'PENDING')
      .reduce((acc, r) => acc.plus(r.balance), new Prisma.Decimal(0));
    return { ...c, debt: debt.toNumber(), records };
  }
  async updateCustomer(id: number, dto: UpdateCustomerDto) {
    active();
    const c = await this.db.customer.findUnique({ where: { id } });
    if (!c) notFound();
    return this.db.customer.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.phone !== undefined && { phone: dto.phone }),
      },
    });
  }
  /** Clientas con deuda, de mayor a menor (RF-32). Incluye las cuentas importadas. */
  async debtors() {
    active();
    const rows = await this.db.reservation.findMany({
      where: { kind: 'ACCOUNT', status: 'PENDING' },
      include: { customer: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const by = new Map<
      number,
      {
        customer: (typeof rows)[number]['customer'];
        debt: Prisma.Decimal;
        count: number;
        oldest: Date;
      }
    >();
    for (const r of rows) {
      const balance = r.total.minus(r.paid);
      const d = by.get(r.customerId);
      if (d) {
        d.debt = d.debt.plus(balance);
        d.count++;
      } else
        by.set(r.customerId, {
          customer: r.customer,
          debt: balance,
          count: 1,
          oldest: r.createdAt,
        });
    }
    return [...by.values()]
      .sort((a, b) => b.debt.comparedTo(a.debt))
      .map((d) => ({ ...d, debt: d.debt.toNumber() }));
  }
  /** Abono a la deuda de la clienta: de la cuenta más vieja a la más nueva (RF-31). */
  payDebt(user: AuthUser, customerId: number, dto: PaymentDto) {
    return this.run(
      user,
      dto,
      'customers/' + customerId + '/payments',
      async (tx) => {
        const c = await tx.customer.findUnique({ where: { id: customerId } });
        if (!c) notFound();
        const open = await tx.reservation.findMany({
          where: { customerId, kind: 'ACCOUNT', status: 'PENDING' },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        });
        const debt = open.reduce(
          (acc, r) => acc.plus(r.total.minus(r.paid)),
          new Prisma.Decimal(0),
        );
        if (debt.lte(0)) invalid('La clienta no tiene deuda');
        let left = new Prisma.Decimal(dto.payment.amount);
        if (left.gt(debt)) invalid('El abono supera la deuda');
        const applied: {
          id: number;
          amount: number;
          status: string;
          saleId: number | null;
        }[] = [];
        for (const r of open) {
          if (left.lte(0)) break;
          const balance = r.total.minus(r.paid);
          const part = Prisma.Decimal.min(balance, left);
          if (part.lte(0)) continue;
          const res = await pay(tx, user, r.id, {
            ...dto,
            payment: { ...dto.payment, amount: part.toNumber() },
          });
          applied.push({
            id: r.id,
            amount: part.toNumber(),
            status: res.status,
            saleId: res.saleId,
          });
          left = left.minus(part);
        }
        return {
          customerId,
          debt: debt.minus(dto.payment.amount).toNumber(),
          applied,
        };
      },
    );
  }
  create(user: AuthUser, dto: BookingDto) {
    return this.run(user, dto, 'create', async (tx) => {
      const account = dto.kind === 'ACCOUNT';
      const customer = await tx.customer.findUnique({
        where: { id: dto.customerId },
      });
      if (!customer) invalid('Elegí una clienta');
      if (!account && !dto.payment) invalid('Ingresá la seña');
      const q = await quote(tx, dto, true);
      if (!q.total.eq(dto.total))
        invalid(
          account
            ? 'Cambió el precio. Revisá el total de la cuenta.'
            : 'Cambió el precio. Revisá el total de la seña.',
        );
      if (dto.payment && q.total.lt(dto.payment.amount))
        invalid('La entrega supera el total');
      const r = await tx.reservation.create({
        data: {
          kind: account ? 'ACCOUNT' : 'RESERVATION',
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
            // El fiado se lleva la prenda: sale como venta, sin venta vinculada hasta que se salde.
            type: account ? 'SALE' : 'RESERVATION',
            quantity: -i.quantity,
            stockAfter: v.stock,
            userId: user.id,
            reason: (account ? 'Venta a cuenta #' : 'Seña #') + r.id,
          },
        });
      }
      if (!dto.payment)
        return {
          id: r.id,
          status: 'PENDING',
          saleId: null,
          balance: q.total.toNumber(),
        };
      return pay(tx, user, r.id, { ...dto, payment: dto.payment });
    });
  }
  payment(user: AuthUser, id: number, dto: PaymentDto) {
    return this.run(user, dto, id + '/payments', (tx) =>
      pay(tx, user, id, dto),
    );
  }
  /**
   * Prenda entregada antes de terminar de pagar la seña (pedido de la clienta, 23/12/2026). El stock no
   * cambia: ya se apartó al señar. La seña sigue pendiente hasta saldarse y ya no se puede cancelar.
   */
  deliver(user: AuthUser, id: number, dto: RequestDto) {
    return this.run(user, dto, id + '/deliver', async (tx) => {
      const r = await pending(tx, id);
      if (r.kind !== 'RESERVATION')
        invalid('Solo se marca como entregada una seña');
      if (r.deliveredAt) invalid('La prenda ya figura como entregada');
      const done = await tx.reservation.update({
        where: { id },
        data: { deliveredAt: new Date(), deliveredById: user.id },
      });
      return { id, status: done.status, deliveredAt: done.deliveredAt };
    });
  }
  cancel(user: AuthUser, id: number, dto: CancelDto) {
    return this.run(user, dto, id + '/cancel', async (tx) => {
      const r = await pending(tx, id);
      // Anular un fiado es como anular una venta: solo la jefa (tabla 4.9, RF-25).
      const account = r.kind === 'ACCOUNT';
      if (account) owner(user);
      else if (r.kind !== 'RESERVATION')
        invalid('Solo podés cancelar una seña o anular una cuenta');
      if (r.deliveredAt)
        invalid('La prenda ya se entregó: no se puede cancelar la seña');
      for (const i of r.items.sort((a, b) => a.variantId - b.variantId)) {
        const v = await tx.productVariant.update({
          where: { id: i.variantId },
          data: { stock: { increment: i.quantity } },
        });
        await tx.stockMovement.create({
          data: {
            variantId: v.id,
            reservationId: id,
            type: account ? 'SALE_VOID' : 'RESERVATION_RELEASE',
            quantity: i.quantity,
            stockAfter: v.stock,
            userId: user.id,
            reason:
              (account ? 'Anulación de venta a cuenta #' : 'Seña #') +
              id +
              ' · ' +
              dto.reason,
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

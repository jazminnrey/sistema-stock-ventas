import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PaymentMethod, Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user.js';
import { ApiException, validationError } from '../common/api-exception.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { dayRange, isDay, todayInArgentina } from '../common/date-range.js';
import {
  balance,
  current,
  conflict,
  lock,
  owner,
  person,
  checkLimit,
  type Tx,
} from './reserve.service.js';
import type {
  RequestDto,
  CountDto,
  ApprovalDto,
  JustifyDto,
  OpenDto,
  TransferDto,
  OutflowDto,
} from './cash.dto.js';

export const enabled = () => process.env.CASH_ENABLED === 'true';
function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object')
    return (
      '{' +
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => JSON.stringify(k) + ':' + canonical(v))
        .join(',') +
      '}'
    );
  return JSON.stringify(value);
}
export async function request(
  tx: Tx,
  user: AuthUser,
  route: string,
  dto: { requestId?: string },
  work: () => Promise<object>,
) {
  const requestId = dto.requestId;
  if (!requestId) throw validationError(['Falta el identificador del pedido']);
  const fingerprint = createHash('sha256')
    .update(route + ' ' + canonical(dto))
    .digest('hex');
  const key = { userId: user.id, requestId };
  const previous = await tx.cashRequest.findUnique({
    where: { userId_requestId: key },
  });
  if (previous) {
    if (previous.fingerprint !== fingerprint) conflict('CASH_REQUEST_CONFLICT');
    return previous.result as Prisma.JsonObject;
  }
  const result = JSON.parse(JSON.stringify(await work())) as Prisma.JsonObject;
  await tx.cashRequest.create({ data: { ...key, fingerprint, result } });
  return result;
}
async function latest(tx: Tx, sessionId: number) {
  return tx.cashCloseAttempt.findFirst({
    where: { sessionId, replacedAt: null },
    include: { countedBy: person, approvedBy: person },
  });
}
function attemptView(a: NonNullable<Awaited<ReturnType<typeof latest>>>) {
  return {
    attemptId: a.id,
    counted: a.counted.toNumber(),
    expected: a.expected.toNumber(),
    difference: a.difference.toNumber(),
    countedAt: a.countedAt,
    countedBy: a.countedBy,
    reason: a.reason,
  };
}
async function view(tx: Tx) {
  const s = await tx.cashSession.findFirst({
    where: { closedAt: null },
    include: { openedBy: person },
  });
  if (!s) return null;
  const a = await latest(tx, s.id);
  return {
    id: s.id,
    shift: s.shift,
    status: s.status,
    openedAt: s.openedAt,
    openedBy: s.openedBy,
    openingCount: s.openingCount.toNumber(),
    expected: (await balance(tx, s)).toNumber(),
    otherMethods: await otherMethods(tx, s.openedAt),
    pendingClose: a ? attemptView(a) : null,
  };
}
/**
 * Lo cobrado desde la apertura con medios que no son billetes (débito, crédito, transferencia, QR): no
 * está en la caja y no se cuenta al cerrar, se muestra para que no lo busquen en el cajón. Suma ventas
 * (sin las que salen de saldar una seña o cuenta, que ya se contaron en cada abono), cambios y abonos.
 */
async function otherMethods(tx: Tx, since: Date) {
  // Lo descontado del sueldo no se cobra en el local: tampoco figura acá (contrato S7).
  const notCash = { notIn: ['CASH', 'PAYROLL'] as PaymentMethod[] };
  const [sales, exchanges, deposits] = await Promise.all([
    tx.salePayment.groupBy({
      by: ['method'],
      where: {
        method: notCash,
        sale: {
          createdAt: { gte: since },
          status: 'COMPLETED',
          reservation: null,
        },
      },
      _sum: { amount: true },
    }),
    tx.exchangePayment.groupBy({
      by: ['method'],
      where: { method: notCash, exchange: { createdAt: { gte: since } } },
      _sum: { amount: true },
    }),
    tx.reservationPayment.groupBy({
      by: ['method'],
      where: { method: notCash, createdAt: { gte: since } },
      _sum: { amount: true },
    }),
  ]);
  const totals = new Map<string, Prisma.Decimal>();
  for (const row of [...sales, ...exchanges, ...deposits])
    totals.set(
      row.method,
      (totals.get(row.method) ?? new Prisma.Decimal(0)).plus(
        row._sum.amount ?? 0,
      ),
    );
  return [...totals.entries()]
    .filter(([, total]) => total.gt(0))
    .map(([method, total]) => ({ method, total: total.toNumber() }));
}
@Injectable()
export class CashService {
  constructor(private readonly db: PrismaService) {}
  async status(user: AuthUser) {
    if (!enabled())
      return { enabled: false, reserveInitialized: false, session: null };
    return this.db.$transaction(async (tx) => {
      await lock(tx);
      const initialized = !!(await tx.cashReserve.count());
      return {
        enabled: true,
        reserveInitialized: initialized,
        session: await view(tx),
        ...(user.role === 'OWNER'
          ? {
              reserveAmount: initialized
                ? (await balance(tx)).toNumber()
                : null,
              pendingAlertCount: await tx.cashAlert.count({
                where: { acknowledgedAt: null },
              }),
            }
          : {}),
      };
    });
  }
  /**
   * Historial de caja de un día (HU-28, contrato S7 "Historial de caja"): turnos abiertos ese día con su
   * apertura, cada movimiento con el efectivo que queda en la caja después, y el cierre. La empleada ve
   * solo el día de hoy y nada que no pase por la caja (los movimientos solo del chanchito).
   */
  async history(user: AuthUser, date?: string) {
    if (!enabled()) conflict('CASH_NOT_ENABLED');
    const isOwner = user.role === 'OWNER';
    const today = todayInArgentina();
    const day = date ?? today;
    if (!isDay(day)) throw validationError(['Revisá la fecha']);
    if (!isOwner && day !== today)
      throw new ApiException(
        403,
        'FORBIDDEN',
        'Solo la jefa puede ver los días anteriores',
      );
    const sessions = await this.db.cashSession.findMany({
      where: { openedAt: dayRange(day, day) },
      orderBy: { id: 'asc' },
      include: {
        openedBy: person,
        closedBy: person,
        attempts: {
          orderBy: { id: 'asc' },
          include: { countedBy: person, approvedBy: person },
        },
        movements: {
          orderBy: { id: 'asc' },
          include: {
            createdBy: person,
            salePayment: { select: { saleId: true } },
            exchangePayment: { select: { exchangeId: true } },
            reservationPayment: { select: { reservationId: true } },
            original: {
              select: { salePayment: { select: { saleId: true } } },
            },
          },
        },
      },
    });
    const legacy = await this.db.legacyCashMovement.findMany({
      where: { date: new Date(`${day}T00:00:00Z`) },
      orderBy: { id: 'asc' },
    });
    return {
      date: day,
      // Lo anotado en la planilla antes de usar la app (HU-31): no es parte de ningún turno.
      legacy: legacy.map((m) => ({
        id: m.id,
        seller: m.seller,
        description: m.description,
        amount: m.amount.toNumber(),
      })),
      sessions: sessions.map((s) => {
        let drawer = s.openingCount;
        const movements = s.movements.flatMap((m) => {
          const delta =
            m.destination === 'DRAWER'
              ? m.amount
              : m.source === 'DRAWER'
                ? m.amount.neg()
                : new Prisma.Decimal(0);
          if (delta.isZero() && !isOwner) return [];
          drawer = drawer.plus(delta);
          return [
            {
              id: m.id,
              createdAt: m.createdAt,
              kind: m.kind,
              source: m.source,
              destination: m.destination,
              amount: m.amount.toNumber(),
              drawerAfter: drawer.toNumber(),
              reason: m.reason,
              createdBy: m.createdBy,
              saleId:
                m.salePayment?.saleId ??
                m.original?.salePayment?.saleId ??
                null,
              exchangeId: m.exchangePayment?.exchangeId ?? null,
              reservationId: m.reservationPayment?.reservationId ?? null,
            },
          ];
        });
        const attempts = s.attempts.map((a) => ({
          ...attemptView(a),
          approvedBy: a.approvedBy,
          approvedAt: a.approvedAt,
          replaced: a.replacedAt !== null,
        }));
        return {
          id: s.id,
          shift: s.shift,
          status: s.closedAt ? 'CLOSED' : s.status,
          openedAt: s.openedAt,
          openedBy: s.openedBy,
          openingCount: s.openingCount.toNumber(),
          openingReason: s.reason,
          closedAt: s.closedAt,
          closedBy: s.closedBy,
          movements,
          // Lo que debería haber ahora (o lo que había al cerrar), según la apertura y los movimientos.
          expected: drawer.toNumber(),
          attempts,
        };
      }),
    };
  }
  async alerts() {
    if (!enabled()) conflict('CASH_NOT_ENABLED');
    const rows = await this.db.cashAlert.findMany({
      where: { acknowledgedAt: null },
      include: { createdBy: person },
      orderBy: { id: 'desc' },
    });
    return {
      items: rows.map((row) => ({
        ...row,
        amount: row.amount?.toNumber() ?? null,
      })),
    };
  }
  async write(
    user: AuthUser,
    route: string,
    dto: RequestDto,
    work: (tx: Tx) => Promise<object>,
  ) {
    if (!enabled()) conflict('CASH_NOT_ENABLED');
    const result = await this.db.$transaction(async (tx) => {
      await lock(tx);
      return request(tx, user, route, dto, () => work(tx));
    });
    // El rechazo debe dejar la alerta confirmada, sin cargar un egreso.
    if (result.insufficient) conflict('CASH_INSUFFICIENT_FUNDS');
    return result;
  }
  open(user: AuthUser, dto: OpenDto) {
    return this.write(user, 'open', dto, async (tx) => {
      const last = await tx.cashSession.findFirst({ orderBy: { id: 'desc' } });
      if (last && !last.closedAt) conflict('CASH_SESSION_EXISTS');
      const prior = last ? await latest(tx, last.id) : null;
      const difference = prior
        ? new Prisma.Decimal(dto.counted).minus(prior.counted)
        : new Prisma.Decimal(0);
      if (!difference.isZero() && !dto.reason)
        conflict('CASH_OPENING_REASON_REQUIRED');
      const s = await tx.cashSession.create({
        data: {
          shift: dto.shift,
          openingCount: dto.counted,
          reason: dto.reason,
          openedById: user.id,
        },
      });
      if (!difference.isZero())
        await tx.cashAlert.create({
          data: {
            type: 'OPENING_DIFFERENCE',
            sessionId: s.id,
            amount: difference,
            reason: dto.reason,
            createdById: user.id,
          },
        });
      return (await view(tx))!;
    });
  }
  move(user: AuthUser, dto: TransferDto | OutflowDto) {
    const destination = 'destination' in dto ? dto.destination : null;
    const kind = 'kind' in dto ? dto.kind : 'TRANSFER';
    if (destination === 'DRAWER') owner(user);
    if (destination === dto.source)
      throw validationError(['Elegí otro destino']);
    return this.write(user, kind, dto, async (tx) => {
      const s = await current(tx, dto.sessionId);
      const funds = await balance(tx, dto.source === 'DRAWER' ? s : undefined);
      if (funds.lt(dto.amount)) {
        await tx.cashAlert.create({
          data: {
            type: 'INSUFFICIENT_FUNDS',
            createdById: user.id,
            sessionId: s.id,
            amount: dto.amount,
            reason: [
              { TRANSFER: 'Pase', EXPENSE: 'Gasto', WITHDRAWAL: 'Retiro' }[
                kind
              ],
              dto.source === 'DRAWER' ? 'caja' : 'chanchito',
              dto.reason,
            ].join(' · '),
          },
        });
        return { insufficient: true };
      }
      if (destination)
        checkLimit(
          (await balance(tx, destination === 'DRAWER' ? s : undefined)).plus(
            dto.amount,
          ),
        );
      const m = await tx.cashMovement.create({
        data: {
          sessionId: s.id,
          source: dto.source,
          destination,
          amount: dto.amount,
          reason: dto.reason,
          kind,
          createdById: user.id,
        },
        include: { createdBy: person },
      });
      return {
        id: m.id,
        sessionId: s.id,
        kind,
        source: m.source,
        destination,
        amount: dto.amount,
        reason: m.reason,
        createdAt: m.createdAt,
        createdBy: m.createdBy,
      };
    });
  }
  close(user: AuthUser, id: number, dto: CountDto | ApprovalDto | JustifyDto) {
    const action =
      'counted' in dto ? 'close' : 'reason' in dto ? 'justify' : 'approve';
    if (action === 'approve') owner(user);
    return this.write(user, action + '/' + id, dto, async (tx) => {
      const s = await current(tx, id, true);
      const previous = await latest(tx, id);
      const now = new Date();
      if ('counted' in dto) {
        if (previous && !previous.reason) conflict('CASH_CLOSE_PENDING');
        if (previous)
          await tx.cashCloseAttempt.update({
            where: { id: previous.id },
            data: { replacedAt: now },
          });
        const expected = await balance(tx, s);
        const difference = new Prisma.Decimal(dto.counted).minus(expected);
        const a = await tx.cashCloseAttempt.create({
          data: {
            sessionId: id,
            expected,
            counted: dto.counted,
            difference,
            countedById: user.id,
          },
          include: { countedBy: person, approvedBy: person },
        });
        if (!difference.isZero()) {
          await tx.cashSession.update({
            where: { id },
            data: { status: 'NEEDS_REASON' },
          });
          await tx.cashAlert.create({
            data: {
              type: 'CLOSING_DIFFERENCE',
              sessionId: id,
              referenceId: a.id,
              amount: difference,
              createdById: user.id,
            },
          });
          return {
            sessionId: id,
            status: 'NEEDS_REASON',
            attempt: attemptView(a),
            closedBy: null,
            closedAt: null,
            approvedBy: null,
          };
        }
      } else {
        if (!previous || previous.id !== dto.attemptId)
          conflict('CASH_ATTEMPT_CHANGED');
        if ('reason' in dto) {
          if (s.status !== 'NEEDS_REASON') conflict('CASH_ATTEMPT_CHANGED');
          await tx.cashSession.update({
            where: { id },
            data: { status: 'PENDING_APPROVAL' },
          });
          await tx.cashAlert.updateMany({
            where: { type: 'CLOSING_DIFFERENCE', referenceId: dto.attemptId },
            data: {
              reason: dto.reason,
              acknowledgedAt: null,
              acknowledgedById: null,
            },
          });
          await tx.cashCloseAttempt.update({
            where: { id: dto.attemptId },
            data: { reason: dto.reason },
          });
          return attemptView((await latest(tx, id))!);
        }
        if (s.status !== 'PENDING_APPROVAL' || !previous.reason)
          conflict('CASH_ATTEMPT_CHANGED');
        await tx.cashCloseAttempt.update({
          where: { id: dto.attemptId },
          data: { approvedById: user.id, approvedAt: now },
        });
      }
      const row = await tx.cashSession.update({
        where: { id },
        data: { status: 'CLOSED', closedAt: now, closedById: user.id },
        include: { closedBy: person },
      });
      const final = (await latest(tx, id))!;
      return {
        sessionId: id,
        status: row.status,
        attempt: attemptView(final),
        closedAt: now,
        closedBy: row.closedBy,
        approvedBy: final.approvedBy,
      };
    });
  }
  acknowledge(user: AuthUser, id: number, dto: RequestDto) {
    return this.write(user, 'ack/' + id, dto, async (tx) => {
      const a = await tx.cashAlert.findUnique({ where: { id } });
      if (!a) throw new ApiException(404, 'NOT_FOUND', 'No existe la alerta');
      if (!a.acknowledgedAt)
        await tx.cashAlert.update({
          where: { id },
          data: { acknowledgedAt: new Date(), acknowledgedById: user.id },
        });
      return tx.cashAlert.findUniqueOrThrow({
        where: { id },
        select: { id: true, acknowledgedAt: true },
      });
    });
  }
}

export async function collect(
  tx: Tx,
  user: AuthUser,
  dto: {
    cashSessionId?: number;
    requestId?: string;
    payments: { method: string }[];
    storeCredit?: { id: number; amount: number };
  },
  kind: 'SALE' | 'EXCHANGE',
  save: () => Promise<number>,
) {
  if (!enabled() || !dto.payments.some((p) => p.method === 'CASH')) {
    if (!dto.storeCredit) return save();
    // Sin efectivo igual: un reintento no puede gastar el saldo dos veces. Ya está bloqueado.
    const saved = await request(tx, user, kind, dto, async () => ({
      id: await save(),
    }));
    return Number(saved.id);
  }
  await lock(tx);
  const result = await request(tx, user, kind, dto, async () => {
    const session = await current(tx, dto.cashSessionId);
    const id = await save();
    const payment =
      kind === 'SALE'
        ? await tx.salePayment.findFirstOrThrow({
            where: { saleId: id, method: 'CASH' },
          })
        : await tx.exchangePayment.findFirstOrThrow({
            where: { exchangeId: id, method: 'CASH' },
          });
    checkLimit((await balance(tx, session)).plus(payment.amount));
    await tx.cashMovement.create({
      data: {
        kind,
        sessionId: session.id,
        destination: 'DRAWER',
        amount: payment.amount,
        createdById: user.id,
        ...(kind === 'SALE'
          ? { salePaymentId: payment.id }
          : { exchangePaymentId: payment.id }),
      },
    });
    return { id };
  });
  return Number(result.id);
}

export async function reverseSale(
  tx: Tx,
  user: AuthUser,
  id: number,
  dto: { requestId?: string; reason: string; fictitiousCashPayment?: boolean },
  save: () => Promise<void>,
) {
  if (!enabled()) {
    await save();
    return false;
  }
  await lock(tx);
  const reservation = await tx.reservation.findUnique({
    where: { saleId: id },
  });
  if (reservation) {
    const alert = await tx.cashAlert.findFirst({
      where: { referenceId: id, type: 'VOID_REVIEW', acknowledgedAt: null },
    });
    if (!alert)
      await tx.cashAlert.create({
        data: {
          type: 'VOID_REVIEW',
          referenceId: id,
          reason: dto.reason,
          createdById: user.id,
          amount: reservation.total,
        },
      });
    return true;
  }
  const payment = await tx.salePayment.findFirst({
    where: { saleId: id, method: 'CASH' },
    include: { receipt: true },
  });
  if (!payment) {
    await save();
    return false;
  }
  const result = await request(tx, user, 'void/' + id, dto, async () => {
    await tx.$queryRaw`SELECT id FROM sales WHERE id=${id} FOR UPDATE`;
    const sale = await tx.sale.findUniqueOrThrow({ where: { id } });
    if (
      sale.status !== 'COMPLETED' ||
      (await tx.exchange.count({ where: { saleId: id } }))
    ) {
      // Reusar los errores de la anulación original. Si hay cambios, la transacción se revierte.
      await save();
      throw new ApiException(
        409,
        'SALE_ALREADY_VOIDED',
        'Esa venta ya está anulada',
      );
    }
    const session = await tx.cashSession.findFirst({
      where: { closedAt: null },
    });
    const receipt = payment.receipt;
    if (
      session &&
      session.id === receipt?.sessionId &&
      session.status !== 'OPEN'
    )
      conflict('CASH_CLOSE_PENDING');
    if (
      !receipt ||
      !session ||
      receipt.sessionId !== session.id ||
      !dto.fictitiousCashPayment ||
      (await balance(tx, session)).lt(payment.amount)
    ) {
      const previous = await tx.cashAlert.findFirst({
        where: { referenceId: id, type: 'VOID_REVIEW', acknowledgedAt: null },
      });
      if (!previous)
        await tx.cashAlert.create({
          data: {
            referenceId: id,
            type: 'VOID_REVIEW',
            sessionId: receipt?.sessionId,
            createdById: user.id,
            amount: payment.amount,
            reason: dto.reason,
          },
        });
      return { review: true };
    }
    await save();
    await tx.cashMovement.create({
      data: {
        kind: 'VOID',
        source: 'DRAWER',
        amount: payment.amount,
        reason: dto.reason,
        originalId: receipt.id,
        sessionId: session.id,
        createdById: user.id,
      },
    });
    return { review: false };
  });
  return result.review === true;
}

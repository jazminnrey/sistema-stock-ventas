import { Prisma } from '@prisma/client';
import { ApiException, validationError } from '../common/api-exception.js';
import type { AuthUser } from '../auth/auth-user.js';
export type Tx = Prisma.TransactionClient;
const messages = {
  CASH_NOT_ENABLED: 'Caja todavía no está habilitada.',
  RESERVE_NOT_INITIALIZED:
    'Pedile a la jefa que confirme el importe inicial del chanchito.',
  RESERVE_ALREADY_INITIALIZED: 'El chanchito ya tiene un importe inicial.',
  CASH_SESSION_EXISTS: 'Ya hay un turno abierto. Actualizá la pantalla.',
  CASH_SESSION_REQUIRED: 'Abrí la caja antes de registrar efectivo.',
  CASH_SESSION_CHANGED: 'Cambió el turno. Revisá la caja antes de continuar.',
  CASH_OPENING_REASON_REQUIRED:
    'El conteo difiere del último cierre. Explicá el motivo para abrir.',
  CASH_INSUFFICIENT_FUNDS:
    'No se pudo completar el movimiento por falta de efectivo. Se avisó a la jefa.',
  CASH_CLOSE_PENDING: 'Hay un cierre en revisión. Revisá la caja.',
  CASH_ATTEMPT_CHANGED: 'El conteo cambió. Revisá el último intento.',
  CASH_REQUEST_CONFLICT:
    'Este pedido ya se usó con otros datos. Revisá la operación.',
};
export function conflict(code: keyof typeof messages): never {
  throw new ApiException(409, code, messages[code]);
}
export function owner(user: AuthUser) {
  if (user.role !== 'OWNER')
    throw new ApiException(
      403,
      'FORBIDDEN',
      'No tenés permiso para hacer esto',
    );
}
// Una sola caja por local. El bloqueo se libera al confirmar o revertir la transacción.
export async function lock(tx: Tx) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(230027, 1)`;
}
export async function current(tx: Tx, id?: number, review = false) {
  const session = await tx.cashSession.findFirst({ where: { closedAt: null } });
  if (!session) conflict('CASH_SESSION_REQUIRED');
  if (session.id !== id) conflict('CASH_SESSION_CHANGED');
  if (!review && session.status !== 'OPEN') conflict('CASH_CLOSE_PENDING');
  return session;
}
export async function balance(
  tx: Tx,
  session?: { id: number; openingCount: Prisma.Decimal },
) {
  const source = session ? 'DRAWER' : 'RESERVE';
  const initial =
    session?.openingCount ??
    (await tx.cashReserve.findUnique({ where: { id: 1 } }))?.amount;
  if (!initial) conflict('RESERVE_NOT_INITIALIZED');
  const where = { sessionId: session?.id };
  const incoming = await tx.cashMovement.aggregate({
    where: { ...where, destination: source },
    _sum: { amount: true },
  });
  const outgoing = await tx.cashMovement.aggregate({
    where: { ...where, source },
    _sum: { amount: true },
  });
  return initial
    .plus(incoming._sum.amount ?? 0)
    .minus(outgoing._sum.amount ?? 0);
}
export function checkLimit(value: Prisma.Decimal) {
  if (value.gt('9999999999.99'))
    throw validationError(['El importe supera el máximo permitido']);
}
export const person = { select: { id: true, name: true } };

import type { PaymentMethod } from '@/shared/lib/payments'
export type Attempt = {
  attemptId: number
  expected: number
  counted: number
  difference: number
  reason: string | null
  countedBy: { name: string }
  countedAt: string
}
export type Shift = {
  id: number
  shift: 'MORNING' | 'AFTERNOON'
  status: 'OPEN' | 'NEEDS_REASON' | 'PENDING_APPROVAL'
  openedAt: string
  openedBy: { name: string }
  openingCount: number
  expected: number
  pendingClose: Attempt | null
  // Lo cobrado con otros medios desde que se abrió el turno: es informativo, no se cuenta.
  otherMethods: { method: PaymentMethod; total: number }[]
}
export type CashState = {
  enabled: boolean
  reserveInitialized: boolean
  reserveAmount?: number | null
  pendingAlertCount?: number
  session: Shift | null
}
export type Alert = {
  id: number
  type: 'OPENING_DIFFERENCE' | 'CLOSING_DIFFERENCE' | 'INSUFFICIENT_FUNDS' | 'VOID_REVIEW'
  amount: number
  reason: string | null
  createdAt: string
  createdBy: { name: string }
  referenceId: number | null
}
export type Command = {
  path: string
  body: Record<string, unknown>
  summary: string
  requestId: string
}
export type Submit = (path: string, body: Record<string, unknown>, summary: string) => void
export type HistoryMovement = {
  id: number
  createdAt: string
  kind: 'SALE' | 'EXCHANGE' | 'VOID' | 'RESERVATION' | 'TRANSFER' | 'EXPENSE' | 'WITHDRAWAL'
  source: 'DRAWER' | 'RESERVE' | null
  destination: 'DRAWER' | 'RESERVE' | null
  amount: number
  drawerAfter: number
  reason: string | null
  createdBy: { name: string }
  saleId: number | null
  exchangeId: number | null
  reservationId: number | null
}
export type HistoryAttempt = Attempt & {
  approvedBy: { name: string } | null
  approvedAt: string | null
  replaced: boolean
}
export type HistorySession = {
  id: number
  shift: 'MORNING' | 'AFTERNOON'
  status: 'OPEN' | 'NEEDS_REASON' | 'PENDING_APPROVAL' | 'CLOSED'
  openedAt: string
  openedBy: { name: string }
  openingCount: number
  openingReason: string | null
  closedAt: string | null
  closedBy: { name: string } | null
  expected: number
  movements: HistoryMovement[]
  attempts: HistoryAttempt[]
}
/** Movimiento anotado en la planilla antes de usar la app (HU-31). Negativo si salió plata. */
export type LegacyMovement = { id: number; seller: string; description: string; amount: number }
export type CashHistory = {
  date: string
  sessions: HistorySession[]
  /** Falta mientras se publica el backend nuevo. */
  legacy?: LegacyMovement[]
}

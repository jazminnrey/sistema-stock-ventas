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

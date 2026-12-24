import type { Customer, Entry } from './api'

/** Lo que falta pagar: señas y cuentas pendientes. Una prenda a prueba todavía no es deuda. */
export const isOwed = (r: Entry) => r.status === 'PENDING' && r.kind !== 'TRIAL'

const sum = (records: Entry[]) =>
  Math.round(records.reduce((acc, r) => acc + r.balance, 0) * 100) / 100

/** Total que falta, separado en cuentas y señas (lo que no es cuenta se paga como la seña, de a uno). */
export function owedBy(records: Entry[]) {
  const pending = records.filter(isOwed)
  const accounts = pending.filter((r) => r.kind === 'ACCOUNT')
  const deposits = pending.filter((r) => r.kind !== 'ACCOUNT')
  return {
    pending,
    total: sum(pending),
    accounts: { count: accounts.length, balance: sum(accounts) },
    deposits: { count: deposits.length, balance: sum(deposits) },
  }
}

export type Folder = ReturnType<typeof owedBy> & { customer: Customer; oldest: string }

/** Una carpeta por clienta con algo pendiente, de la que más debe a la que menos. */
export function folders(records: Entry[]): Folder[] {
  const by = new Map<number, Entry[]>()
  for (const r of records.filter(isOwed)) {
    const own = by.get(r.customer.id)
    if (own) own.push(r)
    else by.set(r.customer.id, [r])
  }
  return [...by.values()]
    .map((own) => ({
      ...owedBy(own),
      customer: own[0].customer,
      oldest: own.reduce((min, r) => (r.createdAt < min ? r.createdAt : min), own[0].createdAt),
    }))
    .sort((a, b) => b.total - a.total || a.customer.name.localeCompare(b.customer.name))
}

/** "2 cuentas · 3 señas" */
export const countText = (f: Pick<Folder, 'accounts' | 'deposits'>) =>
  [
    f.accounts.count && (f.accounts.count === 1 ? '1 cuenta' : f.accounts.count + ' cuentas'),
    f.deposits.count && (f.deposits.count === 1 ? '1 seña' : f.deposits.count + ' señas'),
  ]
    .filter(Boolean)
    .join(' · ')

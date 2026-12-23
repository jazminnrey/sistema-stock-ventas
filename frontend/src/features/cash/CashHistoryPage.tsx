import { Link, useSearchParams } from 'react-router'
import { useSession } from '@/features/auth/session-context'
import { apiErrorMessage } from '@/shared/api/client'
import { formatDateTime, formatTime, money, todayInArgentina } from '@/shared/lib/format'
import { alertClass, card, field } from '@/shared/lib/styles'
import { useCashHistory } from './api'
import type { HistoryMovement, HistorySession, LegacyMovement } from './types'

const STATUS = {
  OPEN: 'Abierto',
  NEEDS_REASON: 'Falta el motivo de la diferencia',
  PENDING_APPROVAL: 'Esperando autorización de la jefa',
  CLOSED: 'Cerrado',
}

/** Qué fue el movimiento, en palabras del local. */
function label(m: HistoryMovement) {
  switch (m.kind) {
    case 'SALE':
      return 'Cobro de venta'
    case 'EXCHANGE':
      return 'Cobro de cambio'
    case 'VOID':
      return 'Anulación de cobro'
    case 'RESERVATION':
      return 'Cobro de seña o cuenta'
    case 'TRANSFER':
      return m.destination === 'RESERVE' ? 'Pasó al chanchito' : 'Volvió del chanchito'
    case 'EXPENSE':
      return m.source === 'RESERVE' ? 'Gasto del chanchito' : 'Gasto'
    case 'WITHDRAWAL':
      return m.source === 'RESERVE' ? 'Retiro del chanchito' : 'Retiro'
  }
}

/** + si entra a la caja, − si sale; sin signo si no pasa por la caja (solo chanchito). */
function signed(m: HistoryMovement) {
  if (m.destination === 'DRAWER') return '+ ' + money(m.amount)
  if (m.source === 'DRAWER') return '− ' + money(m.amount)
  return money(m.amount)
}

function Origin({ m }: { m: HistoryMovement }) {
  if (m.saleId)
    return (
      <Link to={'/ventas/' + m.saleId} className="underline">
        Venta #{m.saleId}
      </Link>
    )
  if (m.exchangeId)
    return (
      <Link to={'/cambios/' + m.exchangeId} className="underline">
        Cambio #{m.exchangeId}
      </Link>
    )
  if (m.reservationId)
    return (
      <Link to="/senas" className="underline">
        Registro #{m.reservationId}
      </Link>
    )
  return null
}

function Shift({ s }: { s: HistorySession }) {
  const close = s.attempts.filter((a) => !a.replaced).at(-1)
  return (
    <section className={card + ' grid gap-3'}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-serif text-xl font-semibold">
          Turno {s.shift === 'MORNING' ? 'mañana' : 'tarde'}
        </h2>
        <span className="text-sm font-semibold">{STATUS[s.status]}</span>
      </div>
      <p>
        <b>Apertura</b> · {formatTime(s.openedAt)} · {s.openedBy.name} · contó{' '}
        {money(s.openingCount)}
        {s.openingReason && <span className="block text-sm">Motivo: {s.openingReason}</span>}
      </p>
      {s.movements.length === 0 ? (
        <p className="text-muted">Sin movimientos de efectivo.</p>
      ) : (
        <ol className="divide-y divide-brand-line/60">
          {s.movements.map((m) => (
            <li key={m.id} className="grid grid-cols-[3.4rem_1fr_auto] items-baseline gap-3 py-2">
              <time className="text-sm text-muted">{formatTime(m.createdAt)}</time>
              <span>
                {label(m)} · {m.createdBy.name}
                <small className="block text-muted">
                  {m.reason}
                  {m.reason && (m.saleId || m.exchangeId || m.reservationId) && ' · '}
                  <Origin m={m} />
                </small>
              </span>
              <span className="text-right whitespace-nowrap">
                <b className="tabular-nums">{signed(m)}</b>
                <small className="block text-muted">Caja {money(m.drawerAfter)}</small>
              </span>
            </li>
          ))}
        </ol>
      )}
      <p className="border-t border-brand-line/70 pt-3">
        <b>{s.status === 'CLOSED' ? 'Esperado al cerrar' : 'Esperado ahora'}</b> ·{' '}
        {money(s.expected)}
      </p>
      {close && (
        <p>
          <b>Cierre</b> · {formatDateTime(close.countedAt)} · {close.countedBy.name} · contó{' '}
          {money(close.counted)} · diferencia{' '}
          <b className={close.difference === 0 ? '' : 'text-red-700'}>{money(close.difference)}</b>
          {close.reason && <span className="block text-sm">Motivo: {close.reason}</span>}
          {close.approvedBy && (
            <span className="block text-sm">Autorizó {close.approvedBy.name}</span>
          )}
        </p>
      )}
    </section>
  )
}

/** Lo que anotaban en la planilla (HU-31): no es de ningún turno, así que no lleva cuenta del efectivo. */
function FromSheet({ movements }: { movements: LegacyMovement[] }) {
  return (
    <section className={card + ' grid gap-3'}>
      <div>
        <h2 className="font-serif text-xl font-semibold">De la planilla</h2>
        <p className="text-sm text-muted">
          Movimientos de efectivo anotados antes de usar la app. No cambian la caja de ahora.
        </p>
      </div>
      <ul className="divide-y divide-brand-line/60">
        {movements.map((m) => (
          <li key={m.id} className="grid grid-cols-[1fr_auto] items-baseline gap-3 py-2">
            <span className="min-w-0 break-words">
              {m.description}
              <small className="block text-muted">{m.seller}</small>
            </span>
            <b className="whitespace-nowrap tabular-nums">
              {m.amount < 0 ? '− ' : '+ '}
              {money(Math.abs(m.amount))}
            </b>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** /caja/historial (HU-28, contrato S7): turnos del día con cada movimiento y el cierre. */
export function CashHistoryPage() {
  const owner = useSession().user?.role === 'OWNER'
  const today = todayInArgentina()
  // `?dia=` en la URL: así «Volver» desde una venta deja el mismo día. La empleada ve solo hoy.
  const [params, setParams] = useSearchParams()
  const day = params.get('dia') ?? ''
  const date = owner && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : today
  const setDate = (next: string) => setParams({ dia: next }, { replace: true })
  const history = useCashHistory(date)
  return (
    <section className="mx-auto grid w-full max-w-3xl gap-4 text-brand-ink">
      <h1 className="page-title">Historial de caja</h1>
      {owner ? (
        <label className="max-w-xs">
          Día
          <input
            type="date"
            className={field}
            value={date}
            max={today}
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
        </label>
      ) : (
        <p className="text-sm text-muted">
          Movimientos de hoy. Los días anteriores los ve la jefa.
        </p>
      )}
      {history.isPending && <p>Consultando…</p>}
      {history.isError && (
        <p role="alert" className={alertClass}>
          {apiErrorMessage(history.error)}
        </p>
      )}
      {history.data?.sessions.length === 0 && !history.data.legacy?.length && (
        <p>Ese día no se abrió la caja.</p>
      )}
      {history.data?.sessions.map((s) => (
        <Shift key={s.id} s={s} />
      ))}
      {!!history.data?.legacy?.length && <FromSheet movements={history.data.legacy} />}
    </section>
  )
}

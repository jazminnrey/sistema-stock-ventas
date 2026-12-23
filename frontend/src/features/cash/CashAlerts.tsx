import { Link } from 'react-router'
import { formatDateTime, money } from '@/shared/lib/format'
import { card, secondaryButton } from '@/shared/lib/styles'
import { useAlerts } from './api'
import type { Submit } from './types'
const titles = {
  OPENING_DIFFERENCE: 'Diferencia al abrir',
  CLOSING_DIFFERENCE: 'Diferencia al cerrar',
  VOID_REVIEW: 'Anulación pendiente de revisión',
  INSUFFICIENT_FUNDS: 'Intento sin fondos suficientes',
}
export function CashAlerts({ submit }: { submit: Submit }) {
  const alerts = useAlerts()
  if (alerts.isError) return <p role="alert">No se pudieron consultar los avisos.</p>
  if (!alerts.data?.length) return null
  return (
    <aside className={card}>
      <h2 className="text-xl font-semibold">Avisos de caja</h2>
      {alerts.data.map((a) => (
        <article key={a.id} className="grid gap-2 border-b border-black/10 py-4">
          <strong>
            {titles[a.type]} · {money(a.amount)}
          </strong>
          <small>
            {a.createdBy.name} · {formatDateTime(a.createdAt)}
          </small>
          <p className="break-words">{a.reason}</p>
          {a.type === 'VOID_REVIEW' && (
            <Link className="underline" to={'/ventas/' + a.referenceId}>
              Revisar venta #{a.referenceId}
            </Link>
          )}
          <button
            type="button"
            className={secondaryButton}
            onClick={() =>
              submit(
                'alerts/' + a.id + '/acknowledge',
                {},
                'Marcar como leído sin modificar la operación',
              )
            }
          >
            Marcar como leído
          </button>
        </article>
      ))}
    </aside>
  )
}

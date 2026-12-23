import { apiErrorMessage } from '@/shared/api/client'
import { formatDay, money } from '@/shared/lib/format'
import { METHOD_LABEL } from '@/shared/lib/payments'
import { ShowMore } from '@/shared/lib/ShowMore'
import { alertClass, card } from '@/shared/lib/styles'
import { cn } from '@/shared/lib/utils'
import type { useLegacySales } from './api'
import type { LegacySale } from './types'

const KIND_LABEL: Record<LegacySale['kind'], string> = {
  SALE: '',
  ACCOUNT: 'A cuenta',
  DEPOSIT: 'Seña',
  ACCOUNT_PAYMENT: 'Pago de cuenta',
  EXCHANGE_DIFFERENCE: 'Diferencia de cambio',
}

/** Lo que había en la planilla esos días (HU-31). Solo para consultar: no se anula ni se cambia. */
export function LegacySales({
  legacy,
  singleDay,
}: {
  legacy: ReturnType<typeof useLegacySales>
  singleDay: boolean
}) {
  const items = legacy.data?.pages.flatMap((p) => p.items) ?? []
  if (legacy.isError)
    return (
      <p role="alert" className={alertClass}>
        No se pudo consultar la planilla. {apiErrorMessage(legacy.error)}
      </p>
    )
  // Desde que se usa la app no hay nada de la planilla: no se muestra ni el título.
  if (items.length === 0) return null
  return (
    <section aria-labelledby="planilla" className="flex flex-col gap-3">
      <div>
        <h2 id="planilla" className="font-serif text-xl font-semibold text-brand-ink">
          De la planilla
        </h2>
        <p className="text-sm text-muted">
          Anotado antes de usar la app. La planilla no guarda la hora.
        </p>
      </div>
      <div className={cn(card, 'p-0 sm:p-0', legacy.isPlaceholderData && 'opacity-60')}>
        <ul className="divide-y divide-brand-line/60">
          {items.map((s) => (
            <li key={s.id} className="flex justify-between gap-3 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <p className="break-words text-brand-ink">
                  {s.quantity !== null && s.quantity !== 1 && `${s.quantity} × `}
                  {[s.code, s.description].filter(Boolean).join(' · ')}
                  {KIND_LABEL[s.kind] && (
                    <span className="ml-2 rounded-md bg-brand-soft px-1.5 text-xs font-bold whitespace-nowrap text-brand-ink">
                      {KIND_LABEL[s.kind]}
                    </span>
                  )}
                </p>
                <p className="text-sm break-words text-muted">
                  {[!singleDay && formatDay(s.date), s.seller, methods(s), s.note]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <Amount sale={s} />
            </li>
          ))}
        </ul>
      </div>
      <ShowMore shown={items.length} total={legacy.data?.pages[0].total ?? 0} query={legacy} />
    </section>
  )
}

function methods({ payments }: LegacySale) {
  const name = (p: LegacySale['payments'][number]) =>
    p.method ? METHOD_LABEL[p.method] : 'Forma de pago sin anotar'
  return payments.length > 1
    ? payments.map((p) => `${name(p)} ${money(p.amount)}`).join(' + ')
    : payments.map(name).join('')
}

/** Fiado o señado: el valor de la prenda, aclarando que ese día no entró esa plata. */
function Amount({ sale }: { sale: LegacySale }) {
  const pending = sale.kind === 'ACCOUNT' || sale.kind === 'DEPOSIT'
  return (
    <p className="shrink-0 text-right whitespace-nowrap text-brand-ink">
      {money(pending ? sale.amount : sale.collected)}
      {pending && <span className="block text-xs text-muted">no suma ese día</span>}
    </p>
  )
}

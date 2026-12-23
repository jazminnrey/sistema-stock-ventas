import { useState } from 'react'
import { apiErrorMessage } from '@/shared/api/client'
import { useLegacyTrials, type LegacyTrial, type LegacyTrialStatus } from './legacy-trials'
import { formatDay, money } from '@/shared/lib/format'
import { ShowMore } from '@/shared/lib/ShowMore'
import { alertClass, card, field } from '@/shared/lib/styles'
import { useDebounced } from '@/shared/lib/use-debounced'
import { cn } from '@/shared/lib/utils'
import { TRIAL_TONE } from './trial-tones'

const LABEL: Record<LegacyTrialStatus, string> = {
  ON_TRIAL: 'A prueba',
  PAID: 'Pagó',
  RETURNED: 'La devolvió',
  ACCOUNT: 'Pasó a cuenta',
  EXCHANGE: 'Cambio, vale o regalo',
  UNCLEAR: 'Sin aclarar',
}
const STATUSES = Object.keys(LABEL) as LegacyTrialStatus[]

/** Hoja CORDOBA de la planilla (HU-31): cada prenda con el color de cómo terminó. Solo para consultar. */
export function LegacyTrials() {
  const [status, setStatus] = useState<LegacyTrialStatus | ''>('')
  const [search, setSearch] = useState('')
  const list = useLegacyTrials(status, useDebounced(search.trim()))
  const items = list.data?.pages.flatMap((p) => p.items) ?? []
  const first = list.data?.pages[0]
  const all = first ? Object.values(first.counts).reduce((a, b) => a + b, 0) : 0

  return (
    <>
      <p className="text-sm text-muted">
        Lo que estaba anotado en la hoja CORDOBA antes de usar la app. Es para consultar: no mueve
        stock ni suma plata, porque lo que se pagó ya está en las ventas de ese día.
      </p>
      <div role="group" aria-label="Estado" className="flex flex-wrap gap-2 text-sm">
        <Chip on={status === ''} onClick={() => setStatus('')} className="bg-white/80">
          Todas ({all})
        </Chip>
        {STATUSES.map((s) => (
          <Chip
            key={s}
            on={status === s}
            onClick={() => setStatus(s)}
            className={TRIAL_TONE[s].soft}
          >
            {LABEL[s]} ({first?.counts[s] ?? 0})
          </Chip>
        ))}
      </div>
      <input
        className={field}
        type="search"
        aria-label="Buscar"
        placeholder="Clienta, prenda, código o nota"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {list.isPending && <p>Consultando…</p>}
      {list.isError && (
        <p role="alert" className={alertClass}>
          {apiErrorMessage(list.error)}
        </p>
      )}
      {list.data && items.length === 0 && (
        <p className={cn(card, 'text-center text-muted')}>
          {search.trim() || status
            ? 'No hay prendas con esa búsqueda.'
            : 'Todavía no se cargó la planilla.'}
        </p>
      )}
      {items.length > 0 && (
        <>
          <ul className={cn('grid gap-2', list.isPlaceholderData && 'opacity-60')}>
            {items.map((t) => (
              <TrialRow key={t.id} t={t} />
            ))}
          </ul>
          <ShowMore shown={items.length} total={first?.total ?? 0} query={list} />
        </>
      )}
    </>
  )
}

function Chip({
  on,
  className,
  ...props
}: { on: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={cn(
        'min-h-9 rounded-full border px-3 py-1',
        className,
        on ? 'border-brand font-semibold ring-1 ring-brand' : 'border-brand-line/60',
      )}
      {...props}
    />
  )
}

function TrialRow({ t }: { t: LegacyTrial }) {
  const tone = TRIAL_TONE[t.status]
  const quantity = t.quantity && t.quantity !== '1' ? `${t.quantity} × ` : ''
  return (
    <li
      className={cn(
        'relative grid gap-1 overflow-hidden rounded-2xl border border-white/80 py-3 pr-4 pl-5',
        tone.soft,
      )}
    >
      <span aria-hidden className={cn('absolute inset-y-0 left-0 w-1.5', tone.bar)} />
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <strong className="text-brand-ink">{t.customer || 'Sin nombre'}</strong>
        <span className="text-sm font-semibold">{LABEL[t.status]}</span>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-brand-ink">
        <span className="min-w-0 break-words">
          {quantity}
          {[t.code, t.description].filter(Boolean).join(' · ')}
        </span>
        {t.price !== null && <span className="whitespace-nowrap">{money(t.price)}</span>}
      </div>
      <p className="text-sm break-words text-muted">
        {[t.date && formatDay(t.date), t.seller, t.observation].filter(Boolean).join(' · ')}
      </p>
    </li>
  )
}

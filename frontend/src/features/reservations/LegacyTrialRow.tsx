import { useState } from 'react'
import { apiErrorMessage } from '@/shared/api/client'
import { formatDateTime, formatDay, money } from '@/shared/lib/format'
import { alertClass } from '@/shared/lib/styles'
import { cn } from '@/shared/lib/utils'
import { useChangeLegacyTrial, type LegacyTrial } from './legacy-trials'
import { TRIAL_LABEL, TRIAL_STATUSES, TRIAL_TONE } from './trial-tones'

/**
 * Una prenda de la hoja CORDOBA (HU-31), de antes de usar la app. Todas pueden corregir en qué quedó; eso solo
 * cambia la lista, porque lo cobrado ya está en las ventas viejas.
 */
export function LegacyTrialRow({ t }: { t: LegacyTrial }) {
  const [editing, setEditing] = useState(false)
  const change = useChangeLegacyTrial()
  const tone = TRIAL_TONE[t.status]
  const quantity = t.quantity && t.quantity !== '1' ? `${t.quantity} × ` : ''
  // A prueba es una prenda apartada del stock: solo puede volver a eso la que vino así de la planilla.
  const original = t.changed?.from ?? t.status
  const options = TRIAL_STATUSES.filter((s) => s !== 'ON_TRIAL' || original === 'ON_TRIAL')
  return (
    <article
      className={cn(
        'relative grid gap-1 overflow-hidden rounded-2xl border border-white/80 py-3 pr-4 pl-5',
        tone.soft,
      )}
    >
      <span aria-hidden className={cn('absolute inset-y-0 left-0 w-1.5', tone.bar)} />
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <strong className="text-brand-ink">{t.customer || 'Sin nombre'}</strong>
        <span className="text-sm font-semibold">{TRIAL_LABEL[t.status]}</span>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-brand-ink">
        <span className="min-w-0 break-words">
          {quantity}
          {[t.code, t.description].filter(Boolean).join(' · ')}
        </span>
        {t.price !== null && <span className="whitespace-nowrap">{money(t.price)}</span>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <p className="min-w-0 text-sm break-words text-muted">
          {[t.date && formatDay(t.date), t.seller, t.observation, 'De la planilla']
            .filter(Boolean)
            .join(' · ')}
        </p>
        <button
          type="button"
          aria-expanded={editing}
          onClick={() => setEditing(!editing)}
          className="min-h-9 text-sm font-semibold text-brand-ink underline underline-offset-2"
        >
          {editing ? 'Cerrar' : 'Cambiar estado'}
        </button>
      </div>
      {t.changed && (
        <p className="text-sm text-muted">
          La planilla decía «{TRIAL_LABEL[t.changed.from]}». Lo cambió {t.changed.by} el{' '}
          {formatDateTime(t.changed.at)}.
        </p>
      )}
      {editing && (
        <div className="grid gap-2 border-t border-brand-line/60 pt-2">
          <p className="text-sm text-brand-ink">
            Corrige cómo quedó anotada. No mueve stock ni suma plata: si paga ahora, cargá la venta
            en Nueva venta.
          </p>
          <div role="group" aria-label="Nuevo estado" className="flex flex-wrap gap-2 text-sm">
            {options.map((s) => (
              <button
                type="button"
                key={s}
                aria-pressed={t.status === s}
                disabled={change.isPending || t.status === s}
                onClick={() =>
                  change.mutate({ id: t.id, status: s }, { onSuccess: () => setEditing(false) })
                }
                className={cn(
                  'min-h-9 rounded-full border bg-white/80 px-3 py-1 text-brand-ink',
                  t.status === s
                    ? 'border-brand font-semibold ring-1 ring-brand'
                    : 'border-brand-line hover:bg-white',
                )}
              >
                {TRIAL_LABEL[s]}
              </button>
            ))}
          </div>
          {change.isError && (
            <p role="alert" className={alertClass}>
              {apiErrorMessage(change.error)}
            </p>
          )}
        </div>
      )}
    </article>
  )
}

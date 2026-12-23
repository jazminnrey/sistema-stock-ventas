import { formatDay, money } from '@/shared/lib/format'
import { cn } from '@/shared/lib/utils'
import type { LegacyTrial } from './legacy-trials'
import { TRIAL_LABEL, TRIAL_TONE } from './trial-tones'

/** Una prenda de la hoja CORDOBA (HU-31), de antes de usar la app. Solo para consultar. */
export function LegacyTrialRow({ t }: { t: LegacyTrial }) {
  const tone = TRIAL_TONE[t.status]
  const quantity = t.quantity && t.quantity !== '1' ? `${t.quantity} × ` : ''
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
      <p className="text-sm break-words text-muted">
        {[t.date && formatDay(t.date), t.seller, t.observation, 'De la planilla']
          .filter(Boolean)
          .join(' · ')}
      </p>
    </article>
  )
}

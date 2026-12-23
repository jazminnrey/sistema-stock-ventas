import type { LegacyTrialStatus } from './legacy-trials'

/** En qué quedó una prenda a prueba, en la app o en la hoja CORDOBA de la planilla. */
export const TRIAL_LABEL: Record<LegacyTrialStatus, string> = {
  ON_TRIAL: 'A prueba',
  PAID: 'Pagó',
  RETURNED: 'La devolvió',
  ACCOUNT: 'Pasó a cuenta',
  EXCHANGE: 'Cambio, vale o regalo',
  UNCLEAR: 'Sin aclarar',
}
export const TRIAL_STATUSES = Object.keys(TRIAL_LABEL) as LegacyTrialStatus[]

const neutral = { bar: 'bg-brand-line', soft: 'bg-brand-soft text-brand-ink' }

/**
 * Colores de cada estado. Los tonos están en `styles/globals.css` (`--color-trial-…`).
 * `bar`: la rayita del costado. `soft`: el fondo pastel con su texto.
 */
export const TRIAL_TONE: Record<LegacyTrialStatus, { bar: string; soft: string }> = {
  ON_TRIAL: { bar: 'bg-trial-pending', soft: 'bg-trial-pending-bg text-trial-pending' },
  PAID: { bar: 'bg-trial-paid', soft: 'bg-trial-paid-bg text-trial-paid' },
  RETURNED: { bar: 'bg-trial-returned', soft: 'bg-trial-returned-bg text-trial-returned' },
  ACCOUNT: neutral,
  EXCHANGE: neutral,
  UNCLEAR: neutral,
}

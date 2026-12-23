/**
 * Colores de cada estado de una prenda a prueba, los mismos en "A prueba" y en la lista vieja de Córdoba.
 * Los tonos están en `styles/globals.css` (`--color-trial-…`).
 */
export type TrialTone =
  'PENDING' | 'ON_TRIAL' | 'PAID' | 'RETURNED' | 'ACCOUNT' | 'EXCHANGE' | 'UNCLEAR'

const pending = { bar: 'bg-trial-pending', soft: 'bg-trial-pending-bg text-trial-pending' }
const neutral = { bar: 'bg-brand-line', soft: 'bg-brand-soft text-brand-ink' }

/** `bar`: la rayita del costado. `soft`: el fondo pastel con su texto. */
export const TRIAL_TONE: Record<TrialTone, { bar: string; soft: string }> = {
  PENDING: pending,
  ON_TRIAL: pending,
  PAID: { bar: 'bg-trial-paid', soft: 'bg-trial-paid-bg text-trial-paid' },
  RETURNED: { bar: 'bg-trial-returned', soft: 'bg-trial-returned-bg text-trial-returned' },
  ACCOUNT: neutral,
  EXCHANGE: neutral,
  UNCLEAR: neutral,
}

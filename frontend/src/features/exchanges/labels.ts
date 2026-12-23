import { formatDay } from '@/shared/lib/format'
import { sizeAndColor } from '@/shared/lib/payments'
import type { Candidate, ExchangeVariant, PriceKind } from './types'

export const variantText = (v: ExchangeVariant) => `Talle ${sizeAndColor(v.size.label, v.color)}`

const EXCLUDED: Record<PriceKind, string> = {
  REGULAR: 'No tiene cambio',
  PROMO: 'No tiene cambio: era promoción',
  QUANTITY: 'No tiene cambio: era precio por cantidad',
  CASH_ONLY: 'No tiene cambio: era solo contado',
}

/** Hasta cuándo se puede cambiar o por qué no. El estado lo decide el backend (contrato S5 §3.2). */
export function candidateText(c: Candidate): string {
  switch (c.status) {
    case 'ELIGIBLE':
    case 'UNKNOWN':
      return `Se puede cambiar hasta el ${formatDay(c.lastDay)}`
    case 'EXCHANGED':
      return 'Ya se cambió'
    case 'EXPIRED':
      return `El plazo venció el ${formatDay(c.lastDay)}`
    case 'EXCLUDED':
      return EXCLUDED[c.priceKind ?? 'REGULAR']
  }
}

export const UNKNOWN_MESSAGE =
  'Esta venta es anterior: no se sabe si fue promoción. Fijate antes de cambiarla.'

/** Las reglas del contrato S5 §3.4. */
export const PHONE = /^[\d +()-]{6,20}$/
export const PHONE_MESSAGE = 'Escribí un teléfono válido'

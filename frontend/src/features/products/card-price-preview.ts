import { toHundredths } from '@/shared/lib/amount'

/**
 * Vista previa del precio tarjeta mientras la jefa escribe (RF-17.1). Excepción a la regla 1 del front,
 * aprobada por jazmin el 13/12/2026: es solo una sugerencia; el precio que vale es el que guarda el backend.
 *
 * Misma cuenta que el backend (contrato S2 §8 #8 y #9): efectivo × (1 + % / 100), redondeado al múltiplo de
 * $10 más cercano (,5 hacia arriba). Siempre sobre el efectivo, nunca sobre la promo. Se hace con enteros
 * (centavos y centésimos de %) para no tener errores de decimales.
 *
 * `null` si el efectivo o el % están vacíos o mal escritos.
 */
export function cardPricePreview(cashPrice: string, cardSurchargePct: string): number | null {
  const cashCents = toHundredths(cashPrice)
  const pctHundredths = toHundredths(cardSurchargePct)
  if (cashCents === null || pctHundredths === null || cashCents === 0n) return null
  // centavos × (10000 + %·100) / 10000 = centavos de tarjeta; / 1000 = cantidad de $10.
  const numerator = cashCents * (10_000n + pctHundredths)
  const denominator = 10_000_000n
  const tens = (numerator * 2n + denominator) / (denominator * 2n)
  return Number(tens * 10n)
}

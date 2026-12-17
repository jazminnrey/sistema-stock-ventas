/**
 * Montos que se escriben al cobrar con varios medios (decisión de jazmin, HU-09): "12000" o "12.000", y los
 * centavos solo con coma ("12.000,50"). El punto es siempre de miles: "12000.50" no vale.
 *
 * Las cuentas se hacen en centavos enteros para no arrastrar errores de decimales. Solo sirven para ayudar
 * mientras se escribe ("Falta cobrar"); si la venta cierra lo decide el backend (excepción anotada en
 * frontend/CLAUDE.md §4.1).
 */
const AMOUNT = /^(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/

export const AMOUNT_FORMAT_MESSAGE = 'Escribí el monto en pesos (ej.: 12.000 o 12.000,50)'
export const AMOUNT_POSITIVE_MESSAGE = 'El monto tiene que ser mayor que 0'

/** "12.000,5" → 1200050 centavos. `null` si está vacío o mal escrito. */
export function toCents(value: string): bigint | null {
  const match = AMOUNT.exec(value.trim())
  if (!match) return null
  return BigInt(match[1].replaceAll('.', '')) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'))
}

/** Un monto de la API (12000.5) en centavos. */
export const fromApi = (value: number) => BigInt(Math.round(value * 100))

/** Centavos → número para mandar a la API o mostrar con `money`. */
export const toApi = (cents: bigint) => Number(cents) / 100

/** Centavos → texto para el campo: 1200050n → "12.000,50". */
export function toField(cents: bigint) {
  const pesos = (cents / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const rest = cents % 100n
  return rest === 0n ? pesos : `${pesos},${rest.toString().padStart(2, '0')}`
}

/** El error de un monto para mostrar debajo del campo; `null` si está bien o todavía vacío. */
export function amountError(value: string): string | null {
  if (value.trim() === '') return null
  const cents = toCents(value)
  if (cents === null) return AMOUNT_FORMAT_MESSAGE
  return cents > 0n ? null : AMOUNT_POSITIVE_MESSAGE
}

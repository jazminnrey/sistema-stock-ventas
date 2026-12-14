import { z } from 'zod'

/**
 * Cómo se escribe un monto o un % (decisión de jazmin, HU-03): solo dígitos, con hasta 2 decimales con
 * coma o punto ("12000" o "12000,50"), sin puntos de miles.
 */
const NUMBER = /^\d+([.,]\d+)?$/
const TWO_DECIMALS = /^(\d+)(?:[.,](\d{1,2}))?$/
const FORMAT_MESSAGE = 'Escribí solo números (ej.: 12000 o 12000,50)'

export const PCT_MESSAGE = 'El recargo va de 0 a 200'

export const toNumber = (value: string) => Number(value.trim().replace(',', '.'))

/** Para cargar un número de la API en un campo: 12000.5 → "12000,5". */
export const toInput = (value: number | null) =>
  value === null ? '' : String(value).replace('.', ',')

/**
 * El valor en centésimos, como entero: "12000,5" → 1200050. `null` si está vacío o mal escrito.
 * Sirve para hacer cuentas sin errores de decimales.
 */
export function toHundredths(value: string): bigint | null {
  const match = TWO_DECIMALS.exec(value.trim())
  if (!match) return null
  return BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'))
}

interface AmountRules {
  /** Mensaje si está vacío; sin él, el campo es opcional. */
  required?: string
  /** `true`: > 0. `false`: ≥ 0. */
  positive: boolean
  /** Para el %: de 0 a 200. */
  max?: { value: number; message: string }
}

/** Mismas reglas que el backend (contrato S2 §3.3.3, §3.6.2 y §8 #11), nunca más estrictas. */
export function amount({ required, positive, max }: AmountRules) {
  return z.string().superRefine((raw, ctx) => {
    const value = raw.trim()
    if (!value) {
      if (required) ctx.addIssue({ code: 'custom', message: required })
      return
    }
    if (!NUMBER.test(value)) {
      ctx.addIssue({ code: 'custom', message: FORMAT_MESSAGE })
      return
    }
    if (/[.,]\d{3,}$/.test(value)) {
      ctx.addIssue({ code: 'custom', message: 'Hasta 2 decimales' })
      return
    }
    const n = toNumber(value)
    if (positive && n <= 0) {
      ctx.addIssue({ code: 'custom', message: 'Tiene que ser mayor que 0' })
    }
    if (max && n > max.value) ctx.addIssue({ code: 'custom', message: max.message })
  })
}

/** El % de recargo: de 0 a 200, hasta 2 decimales. */
export const surchargePct = (rules: { required?: string } = {}) =>
  amount({ ...rules, positive: false, max: { value: 200, message: PCT_MESSAGE } })

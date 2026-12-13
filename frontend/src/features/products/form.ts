import { z } from 'zod'
import type { CreateProductBody, ProductOwner, UpdateProductBody, VariantBody } from './types'

/**
 * Montos (decisión de jazmin, HU-03): solo dígitos, con hasta 2 decimales con coma o punto
 * ("12000" o "12000,50"), sin puntos de miles.
 */
const NUMBER = /^\d+([.,]\d+)?$/
const FORMAT_MESSAGE = 'Escribí solo números (ej.: 12000 o 12000,50)'

export const toNumber = (value: string) => Number(value.trim().replace(',', '.'))
/** Para cargar un monto de la API en un campo: 12000.5 → "12000,5". */
export const toInput = (value: number | null) =>
  value === null ? '' : String(value).replace('.', ',')

interface AmountRules {
  /** Mensaje si está vacío; sin él, el campo es opcional. */
  required?: string
  /** `true`: > 0. `false`: ≥ 0. */
  positive: boolean
  /** Para el %: de 0 a 200. */
  max?: { value: number; message: string }
}

/** Mismas reglas que el backend (contrato S2 §3.3.3 y §8 #11), nunca más estrictas. */
function amount({ required, positive, max }: AmountRules) {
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

const PCT_MESSAGE = 'El recargo va de 0 a 200'

export const variantSchema = z.object({
  sizeId: z.string().min(1, 'Elegí un talle'),
  // El backend saca los espacios de los bordes antes de contar los 30.
  color: z
    .string()
    .refine((v) => v.trim().length <= 30, 'El color puede tener hasta 30 caracteres'),
  stock: z.string().trim().regex(/^\d+$/, 'La cantidad tiene que ser un número entero, 0 o más'),
})

export const productSchema = z.object({
  // El backend saca los espacios de los bordes y lo pasa a mayúsculas (§8 #1).
  code: z
    .string()
    .refine((v) => v.trim().length > 0, 'Ingresá el código')
    .refine((v) => v.trim().length <= 40, 'El código puede tener hasta 40 caracteres'),
  name: z
    .string()
    .min(1, 'Ingresá el nombre')
    .max(120, 'El nombre puede tener hasta 120 caracteres'),
  categoryId: z.string().regex(/^\d+$/, 'Elegí una categoría'),
  cost: amount({ positive: false }),
  cashPrice: amount({ required: 'Ingresá el precio efectivo', positive: true }),
  cardSurchargePct: amount({
    positive: false,
    max: { value: 200, message: PCT_MESSAGE },
  }),
  cardPrice: amount({ positive: true }),
  promoPrice: amount({ positive: true }),
  variants: z.array(variantSchema),
})

export type ProductFormValues = z.infer<typeof productSchema>
export type VariantFormValues = z.infer<typeof variantSchema>

export const emptyVariant: VariantFormValues = {
  sizeId: '',
  color: '',
  stock: '',
}

export const emptyProduct: ProductFormValues = {
  code: '',
  name: '',
  categoryId: '',
  cost: '',
  cashPrice: '',
  cardSurchargePct: '',
  cardPrice: '',
  promoPrice: '',
  variants: [],
}

export function valuesFrom(product: ProductOwner): ProductFormValues {
  return {
    code: product.code,
    name: product.name,
    categoryId: String(product.category.id),
    cost: toInput(product.cost),
    cashPrice: toInput(product.cashPrice),
    cardSurchargePct: toInput(product.cardSurchargePct),
    cardPrice: toInput(product.cardPrice),
    promoPrice: toInput(product.promoPrice),
    variants: [],
  }
}

const optional = (value: string) => (value.trim() ? toNumber(value) : undefined)

export function toVariantBody(v: VariantFormValues): VariantBody {
  const color = v.color.trim()
  return {
    sizeId: Number(v.sizeId),
    stock: Number(v.stock),
    ...(color ? { color } : {}),
  }
}

/**
 * Alta (§3.3.3). Lo vacío no se manda: sin costo ni promo; el % por defecto del local y el precio
 * tarjeta los pone el backend (§8 #7 a #9).
 */
export function toCreateBody(v: ProductFormValues): CreateProductBody {
  return {
    code: v.code,
    name: v.name,
    categoryId: Number(v.categoryId),
    cost: optional(v.cost),
    cashPrice: toNumber(v.cashPrice),
    cardSurchargePct: optional(v.cardSurchargePct),
    cardPrice: optional(v.cardPrice),
    promoPrice: optional(v.promoPrice),
    variants: v.variants.map(toVariantBody),
  }
}

type Dirty = Partial<Record<keyof ProductFormValues, unknown>>

/**
 * Edición (§3.3.4): solo lo que la jefa cambió. Así, si cambia el efectivo o el % y no toca el
 * precio tarjeta, el backend lo recalcula. Costo y promo vacíos se mandan en `null` (se borran);
 * el precio tarjeta y el % vacíos no se mandan.
 */
export function toUpdateBody(v: ProductFormValues, dirty: Dirty): UpdateProductBody {
  const body: UpdateProductBody = {}
  if (dirty.code) body.code = v.code
  if (dirty.name) body.name = v.name
  if (dirty.categoryId) body.categoryId = Number(v.categoryId)
  if (dirty.cost) body.cost = optional(v.cost) ?? null
  if (dirty.cashPrice) body.cashPrice = toNumber(v.cashPrice)
  if (dirty.cardSurchargePct && v.cardSurchargePct.trim()) {
    body.cardSurchargePct = toNumber(v.cardSurchargePct)
  }
  if (dirty.cardPrice && v.cardPrice.trim()) body.cardPrice = toNumber(v.cardPrice)
  if (dirty.promoPrice) body.promoPrice = optional(v.promoPrice) ?? null
  return body
}

import { z } from 'zod'
import { amount, surchargePct, toInput, toNumber } from '@/shared/lib/amount'
import type { ProductOwner } from '@/shared/api/catalog'
import type { CreateProductBody, UpdateProductBody, VariantBody } from './types'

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
  cardSurchargePct: surchargePct(),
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

import { z } from 'zod'
import { amount, surchargePct, toInput, toNumber } from '@/shared/lib/amount'
import type { ProductOwner, QuantityPrice } from '@/shared/api/catalog'
import type { CreateProductBody, UpdateProductBody, VariantBody } from './types'

export const variantSchema = z.object({
  sizeId: z.string().min(1, 'Elegí un talle'),
  // El backend saca los espacios de los bordes antes de contar los 30.
  color: z
    .string()
    .refine((v) => v.trim().length <= 30, 'El color puede tener hasta 30 caracteres'),
  stock: z.string().trim().regex(/^\d+$/, 'La cantidad tiene que ser un número entero, 0 o más'),
})

/** Precio por cantidad (contrato S4 §3.11.2). Si se repite una cantidad, lo dice el backend. */
export const quantityPriceSchema = z.object({
  quantity: z.string().refine((raw) => {
    const value = raw.trim()
    return /^\d+$/.test(value) && Number(value) >= 2 && Number(value) <= 99
  }, 'La cantidad tiene que ser un entero de 2 a 99'),
  totalPrice: amount({ required: 'Ingresá el total', positive: true }),
})

/** Hasta 10 por prenda (S4 §3.11.2). */
export const MAX_QUANTITY_PRICES = 10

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
  /** "" = sin proveedor (contrato S4 §3.10.2). */
  supplierId: z.string(),
  cashOnly: z.boolean(),
  cost: amount({ positive: false }),
  cashPrice: amount({ required: 'Ingresá el precio efectivo', positive: true }),
  // Con "solo contado" los dos campos de tarjeta quedan deshabilitados y React Hook Form los manda en
  // `undefined`: no se validan ni se envían.
  cardSurchargePct: surchargePct().optional(),
  cardPrice: amount({ positive: true }).optional(),
  promoPrice: amount({ positive: true }),
  quantityPrices: z.array(quantityPriceSchema),
  variants: z.array(variantSchema),
})

export type ProductFormValues = z.infer<typeof productSchema>
export type VariantFormValues = z.infer<typeof variantSchema>
export type QuantityPriceFormValues = z.infer<typeof quantityPriceSchema>

export const emptyQuantityPrice: QuantityPriceFormValues = { quantity: '', totalPrice: '' }

export const emptyVariant: VariantFormValues = {
  sizeId: '',
  color: '',
  stock: '',
}

export const emptyProduct: ProductFormValues = {
  code: '',
  name: '',
  categoryId: '',
  supplierId: '',
  cashOnly: false,
  cost: '',
  cashPrice: '',
  cardSurchargePct: '',
  cardPrice: '',
  promoPrice: '',
  quantityPrices: [],
  variants: [],
}

export function valuesFrom(product: ProductOwner): ProductFormValues {
  return {
    code: product.code,
    name: product.name,
    categoryId: String(product.category.id),
    supplierId: product.supplier ? String(product.supplier.id) : '',
    cashOnly: product.cashOnly,
    cost: toInput(product.cost),
    cashPrice: toInput(product.cashPrice),
    cardSurchargePct: toInput(product.cardSurchargePct),
    cardPrice: toInput(product.cardPrice),
    promoPrice: toInput(product.promoPrice),
    quantityPrices: product.quantityPrices.map((q) => ({
      quantity: String(q.quantity),
      totalPrice: toInput(q.totalPrice),
    })),
    variants: [],
  }
}

const optional = (value: string | undefined) => (value?.trim() ? toNumber(value) : undefined)

const toQuantityPrices = (rows: QuantityPriceFormValues[]): QuantityPrice[] =>
  rows.map((q) => ({ quantity: Number(q.quantity), totalPrice: toNumber(q.totalPrice) }))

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
 * tarjeta los pone el backend (§8 #7 a #9). Una prenda "solo contado" no lleva precio tarjeta ni %
 * (S4 §3.10.2): no se mandan.
 */
export function toCreateBody(v: ProductFormValues): CreateProductBody {
  return {
    code: v.code,
    name: v.name,
    categoryId: Number(v.categoryId),
    supplierId: v.supplierId ? Number(v.supplierId) : undefined,
    cashOnly: v.cashOnly,
    cost: optional(v.cost),
    cashPrice: toNumber(v.cashPrice),
    cardSurchargePct: v.cashOnly ? undefined : optional(v.cardSurchargePct),
    cardPrice: v.cashOnly ? undefined : optional(v.cardPrice),
    promoPrice: optional(v.promoPrice),
    quantityPrices: toQuantityPrices(v.quantityPrices),
    variants: v.variants.map(toVariantBody),
  }
}

type Dirty = Partial<Record<keyof ProductFormValues, unknown>>

/**
 * Edición (§3.3.4): solo lo que la jefa cambió. Así, si cambia el efectivo o el % y no toca el
 * precio tarjeta, el backend lo recalcula. Costo y promo vacíos se mandan en `null` (se borran);
 * el precio tarjeta y el % vacíos no se mandan. `supplierId` vacío se manda en `null` (se saca el
 * proveedor). Con "solo contado" no se mandan precio tarjeta ni %; al volver a común, el backend los
 * calcula con lo que venga o con el % del local (S4 §3.10.2, §8 #28). Los precios por cantidad van con la
 * lista entera, y solo si son distintos de `savedQuantityPrices`, los guardados (S4 §3.11.2).
 */
export function toUpdateBody(
  v: ProductFormValues,
  dirty: Dirty,
  savedQuantityPrices: QuantityPriceFormValues[],
): UpdateProductBody {
  const body: UpdateProductBody = {}
  if (dirty.code) body.code = v.code
  if (dirty.name) body.name = v.name
  if (dirty.categoryId) body.categoryId = Number(v.categoryId)
  if (dirty.supplierId) body.supplierId = v.supplierId ? Number(v.supplierId) : null
  if (dirty.cashOnly) body.cashOnly = v.cashOnly
  if (dirty.cost) body.cost = optional(v.cost) ?? null
  if (dirty.cashPrice) body.cashPrice = toNumber(v.cashPrice)
  if (!v.cashOnly) {
    const pct = optional(v.cardSurchargePct)
    if (dirty.cardSurchargePct && pct !== undefined) body.cardSurchargePct = pct
    const cardPrice = optional(v.cardPrice)
    if (dirty.cardPrice && cardPrice !== undefined) body.cardPrice = cardPrice
  }
  if (dirty.promoPrice) body.promoPrice = optional(v.promoPrice) ?? null
  const quantityPrices = toQuantityPrices(v.quantityPrices)
  if (JSON.stringify(quantityPrices) !== JSON.stringify(toQuantityPrices(savedQuantityPrices))) {
    body.quantityPrices = quantityPrices
  }
  return body
}

/** Tipos del catálogo, iguales al contrato S2 §2. */

export type SizeKind = 'LETTER' | 'NUMBER' | 'ONE_SIZE'

export interface Size {
  id: number
  label: string
  kind: SizeKind
  sortOrder: number
}

export interface Category {
  id: number
  name: string
}

export type StockStatus = 'OK' | 'LOW' | 'OUT'

export interface Variant {
  id: number
  size: Size
  /** "" = sin color. */
  color: string
  stock: number
  active: boolean
  status: StockStatus
}

/** Lo que ve cualquier usuaria: sin costo ni % de recargo (RF-19). */
export interface ProductPublic {
  id: number
  code: string
  name: string
  category: Category
  cashPrice: number
  cardPrice: number
  promoPrice: number | null
  active: boolean
  totalStock: number
  variants: Variant[]
}

/** Lo que ve la jefa. */
export interface ProductOwner extends ProductPublic {
  cost: number | null
  cardSurchargePct: number
}

/** Cuerpo de POST /products (§3.3.3). */
export interface CreateProductBody {
  code: string
  name: string
  categoryId: number
  cost?: number | null
  cashPrice: number
  cardSurchargePct?: number
  cardPrice?: number
  promoPrice?: number | null
  variants?: VariantBody[]
}

/** Cuerpo de PATCH /products/:id (§3.3.4): todo opcional, sin variantes ni stock. */
export type UpdateProductBody = Partial<Omit<CreateProductBody, 'variants'>>

/** Una variante en el alta o en POST /products/:id/variants (§3.4.1). */
export interface VariantBody {
  sizeId: number
  color?: string
  stock: number
}

/** Una fila del historial de precios (contrato S2 §2). */
export interface PriceHistoryRow {
  cost: number | null
  cashPrice: number
  cardPrice: number
  promoPrice: number | null
  cardSurchargePct: number
  changedBy: { id: number; name: string }
  /** ISO UTC. */
  changedAt: string
}

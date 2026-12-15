/** Cuerpos y filas propios de la gestión de prendas (contrato S2 §2 a §3.5). */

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

import type { QuantityPrice } from '@/shared/api/catalog'

/** Cuerpos y filas propios de la gestión de prendas (contrato S2 §2 a §3.5). */

/** Cuerpo de POST /products (§3.3.3). */
export interface CreateProductBody {
  code: string
  name: string
  categoryId: number
  /** `null` o ausente = sin proveedor; en el PATCH, `null` lo saca (contrato S4 §3.10.2). */
  supplierId?: number | null
  /** "Solo contado": con `true` no se mandan `cardSurchargePct` ni `cardPrice` (S4 §3.10.2). */
  cashOnly?: boolean
  cost?: number | null
  cashPrice: number
  cardSurchargePct?: number
  cardPrice?: number
  promoPrice?: number | null
  /** Hasta 10, sin repetir la cantidad; en el PATCH reemplaza la lista entera (S4 §3.11.2). */
  quantityPrices?: QuantityPrice[]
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

/** Una fila del historial de precios (contrato S2 §2; tarjeta y % en `null` si era solo contado, S4 §2). */
export interface PriceHistoryRow {
  cost: number | null
  cashPrice: number
  cardPrice: number | null
  promoPrice: number | null
  cardSurchargePct: number | null
  /** Los que quedaron con ese cambio (S4 §3.11.2). */
  quantityPrices: QuantityPrice[]
  changedBy: { id: number; name: string }
  /** ISO UTC. */
  changedAt: string
}

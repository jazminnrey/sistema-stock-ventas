/** Tipos de movimientos de stock, iguales al contrato S4 §2. */

export type StockMovementType =
  | 'INITIAL_LOAD'
  | 'RESTOCK'
  | 'ADJUSTMENT'
  | 'SALE'
  | 'SALE_VOID'
  | 'EXCHANGE_RETURN'
  | 'EXCHANGE_DELIVERY'
  | 'RESERVATION'
  | 'RESERVATION_RELEASE'
  | 'OWNER_WITHDRAWAL'

/** Contrato S3 §2. */
export type SaleChannel = 'STORE' | 'CORDOBA'

/** Lo que se pide para cargar un ingreso o un ajuste (§3.1). */
export interface StockMovementInput {
  type: 'RESTOCK' | 'ADJUSTMENT'
  reason: string
  items: { variantId: number; quantity: number }[]
}

/** Una fila del historial (§3.2). Sin costo ni % de recargo (RF-19). */
export interface StockMovement {
  id: number
  type: StockMovementType
  /** Con signo: + entra, − sale. */
  quantity: number
  /** Stock que quedó en la variante. */
  stockAfter: number
  reason: string | null
  user: { id: number; name: string }
  product: { id: number; code: string; name: string }
  /** `color` "" = sin color. */
  variant: { id: number; size: { id: number; label: string }; color: string }
  /** Solo en SALE y SALE_VOID. */
  sale: { id: number; channel: SaleChannel } | null
  /** Solo en EXCHANGE_RETURN y EXCHANGE_DELIVERY (contrato S5 §3.7). */
  exchange: { id: number } | null
  /** ISO UTC. */
  createdAt: string
}

/** Hojas de la planilla vieja "ROPA STOCK" (§3.9.1). */
export type LegacySeason = 'SHEET_2023_2026' | 'SUMMER_2022_2023'

/** Una fila de la planilla vieja (§3.9.1). Los números van como están en la planilla; `null` = vacío. */
export interface LegacyStock {
  id: number
  season: LegacySeason
  article: string
  /** Ingresaron. */
  received: number | null
  /** Vendidas. */
  sold: number | null
  price: number | null
  /** Quedaron. */
  remaining: number | null
}

/** Filtros de GET /legacy-stock (§3.9.1). Los vacíos no se mandan. */
export interface LegacyStockFilters {
  q?: string
  season?: LegacySeason
}

/** Respuesta paginada (contrato S2 §2). */
export interface Page<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

/** Filtros de GET /stock-movements (§3.2). Los vacíos no se mandan. */
export interface MovementFilters {
  productId?: number
  type?: StockMovementType
  channel?: SaleChannel
  /** aaaa-mm-dd, hora de Argentina, inclusive. */
  from?: string
  to?: string
}

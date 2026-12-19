import type { ChosenProduct } from './ProductSearch'
import type { SaleChannel, StockMovementType } from './types'

/** Lo que la pantalla guarda de los filtros del historial (contrato S4 §3.2). */
export interface FilterState {
  product: ChosenProduct | null
  channel: SaleChannel | ''
  type: StockMovementType | ''
  from: string
  to: string
}

export const EMPTY_FILTERS: FilterState = { product: null, channel: '', type: '', from: '', to: '' }

import type { LegacySeason, SaleChannel, StockMovement, StockMovementType } from './types'

/** Nombre de cada tipo en pantalla (HISTORIAS_SPRINT_4 §2.1). */
export const TYPE_LABEL: Record<StockMovementType, string> = {
  RESTOCK: 'Ingreso',
  ADJUSTMENT: 'Ajuste',
  SALE: 'Venta',
  SALE_VOID: 'Anulación',
  INITIAL_LOAD: 'Carga inicial',
  EXCHANGE_RETURN: 'Devolución',
  RESERVATION: 'Seña',
  RESERVATION_RELEASE: 'Cancelación de seña',
  EXCHANGE_DELIVERY: 'Entrega por cambio',
  OWNER_WITHDRAWAL: 'Retiro de la jefa',
}

/** Opciones del filtro "Tipo", en el orden de §2.1 (sin seña ni venta a cuenta), con los de un cambio (HU-26). */
export const TYPE_FILTER: StockMovementType[] = [
  'RESTOCK',
  'ADJUSTMENT',
  'OWNER_WITHDRAWAL',
  'SALE',
  'SALE_VOID',
  'EXCHANGE_RETURN',
  'EXCHANGE_DELIVERY',
  'RESERVATION',
  'RESERVATION_RELEASE',
  'INITIAL_LOAD',
]

/** Opciones del filtro "Origen", con los textos de la demo. */
export const CHANNEL_FILTER: { value: SaleChannel; label: string }[] = [
  { value: 'STORE', label: 'Solo el local' },
  { value: 'CORDOBA', label: 'Solo Córdoba' },
]

/** "Venta" o "Venta · Córdoba" (decisión de jazmin en HU-12). */
export function movementLabel(m: StockMovement) {
  const label = TYPE_LABEL[m.type]
  return m.sale?.channel === 'CORDOBA' ? `${label} · Córdoba` : label
}

/** "M" o "M · Negro". */
export const sizeAndColor = (size: string, color: string) => (color ? `${size} · ${color}` : size)

/** "+3" o "−2" (con el signo menos de la demo). */
export const signed = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`)

/**
 * Opciones de "Movimiento" del formulario (§2.1) y el motivo que se propone con cada una (decisión de
 * jazmin en HU-12). La jefa lo puede cambiar.
 */
export const MOVEMENT_OPTIONS = [
  {
    key: 'restock',
    label: 'Ingreso de mercadería (suma)',
    type: 'RESTOCK',
    sign: 1,
    reason: 'Compra a proveedor',
  },
  {
    key: 'adjust-minus',
    label: 'Ajuste por conteo (resta)',
    type: 'ADJUSTMENT',
    sign: -1,
    reason: 'Ajuste por conteo',
  },
  {
    key: 'adjust-plus',
    label: 'Ajuste por conteo (suma)',
    type: 'ADJUSTMENT',
    sign: 1,
    reason: 'Ajuste por conteo',
  },
] as const

export type MovementOption = (typeof MOVEMENT_OPTIONS)[number]

/** Temporadas de la planilla vieja (§3.9.1), con los nombres y el orden del filtro de la demo. */
export const LEGACY_SEASON_LABEL: Record<LegacySeason, string> = {
  SUMMER_2022_2023: 'Verano 2022/2023',
  SHEET_2023_2026: 'Planilla 2023-2026',
}
export const LEGACY_SEASONS: LegacySeason[] = ['SUMMER_2022_2023', 'SHEET_2023_2026']

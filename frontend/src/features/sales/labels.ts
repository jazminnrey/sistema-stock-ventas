export const garments = (n: number) => (n === 1 ? '1 prenda' : `${n} prendas`)

/** Opciones del filtro Origen (como en el historial de stock). */
export const CHANNEL_OPTIONS = [
  { value: 'STORE', label: 'Local' },
  { value: 'CORDOBA', label: 'Córdoba' },
] as const

/** Opciones del filtro Estado. */
export const STATUS_OPTIONS = [
  { value: 'COMPLETED', label: 'Completadas' },
  { value: 'VOIDED', label: 'Anuladas' },
] as const

/** "1 venta" o "3 ventas". */
export const salesText = (n: number) => (n === 1 ? '1 venta' : `${n} ventas`)

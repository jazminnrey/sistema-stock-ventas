import type { Variant } from '@/shared/api/catalog'

/**
 * Marcas de poco stock y agotado (HU-06, docs/prototipo/STOCK_TABLA.md), iguales en la tabla de stock y
 * en la prenda. Solo para talles activos: uno dado de baja tiene 0 pero no está "agotado".
 */
export function stockMarkClass(v: Pick<Variant, 'active' | 'status'>) {
  if (!v.active) return ''
  if (v.status === 'LOW') return 'rounded-md bg-stock-low-bg px-1.5 font-bold text-stock-low-ink'
  if (v.status === 'OUT') return 'text-stock-out'
  return ''
}

/** Texto del estado, para que el color no sea la única señal (regla 12). */
export function stockStatusText(v: Pick<Variant, 'active' | 'status'>) {
  if (!v.active) return null
  if (v.status === 'LOW') return 'poco stock'
  if (v.status === 'OUT') return 'agotado'
  return null
}

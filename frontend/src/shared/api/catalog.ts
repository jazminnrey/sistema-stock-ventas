import { useQuery } from '@tanstack/react-query'
import { api } from './client'

/**
 * Catálogo que comparten las prendas (HU-03) y el stock (HU-05): tipos iguales al contrato S2 §2,
 * talles y categorías.
 */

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

export function useSizes() {
  return useQuery({
    queryKey: ['sizes'],
    queryFn: async () => (await api.get<Size[]>('/sizes')).data,
    // Los talles son los del seed: no cambian desde la app.
    staleTime: Infinity,
  })
}

export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await api.get<Category[]>('/categories')).data,
  })
}

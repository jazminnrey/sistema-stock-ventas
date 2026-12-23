import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from './client'

/**
 * Catálogo que comparten las prendas (HU-03) y el stock (HU-05): tipos iguales al contrato S2 §2,
 * talles, categorías y proveedores (S4 §3.10, HU-29).
 */

/** `UNASSIGNED` = "Sin talle", solo para el stock importado de la planilla (S4 §3.7, HU-16). */
export type SizeKind = 'LETTER' | 'NUMBER' | 'ONE_SIZE' | 'UNASSIGNED'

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

/** Proveedor de las prendas (contrato S4 §2, HU-29). */
export interface Supplier {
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

/** Llevando `quantity` unidades de la prenda se cobra `totalPrice` en total (contrato S4 §3.11.2). */
export interface QuantityPrice {
  quantity: number
  totalPrice: number
}

/** Lo que ve cualquier usuaria: sin costo ni % de recargo (RF-19). */
export interface ProductPublic {
  id: number
  code: string
  name: string
  category: Category
  /** `null` = sin proveedor (contrato S4 §3.10.2). */
  supplier: Supplier | null
  /** "Solo contado": sin precio tarjeta, se paga con efectivo o QR (S4 §3.10.2 y §3.11.1). */
  cashOnly: boolean
  cashPrice: number
  /** `null` solo si `cashOnly`. */
  cardPrice: number | null
  promoPrice: number | null
  /** De menor a mayor cantidad; `[]` si no tiene. */
  quantityPrices: QuantityPrice[]
  active: boolean
  totalStock: number
  variants: Variant[]
}

/** Lo que ve la jefa. */
export interface ProductOwner extends ProductPublic {
  cost: number | null
  /** `null` solo si `cashOnly`. */
  cardSurchargePct: number | null
}

export function useSizes() {
  return useQuery({
    queryKey: ['sizes'],
    queryFn: async () => (await api.get<Size[]>('/sizes')).data,
    // Los talles son los del seed: no cambian desde la app.
    staleTime: Infinity,
  })
}

/**
 * Talles que se pueden elegir al cargar una prenda o un talle nuevo: todos menos "Sin talle", que es
 * solo para el stock que vino de la planilla (S4 §3.7, CA-16.3). En Stock sí se filtra por él.
 */
export function selectableSizes(sizes: Size[] | undefined): Size[] {
  return (sizes ?? []).filter((s) => s.kind !== 'UNASSIGNED')
}

export const suppliersKey = ['suppliers'] as const

/** GET /suppliers (contrato S4 §3.10.1): los activos, por nombre. Lo ven las dos. */
export function useSuppliers() {
  return useQuery({
    queryKey: suppliersKey,
    queryFn: async () => (await api.get<Supplier[]>('/suppliers')).data,
  })
}

export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await api.get<Category[]>('/categories')).data,
  })
}

/** Respuesta paginada (contrato S2 §2). */
export interface Page<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

type Product = ProductPublic | ProductOwner

/** Buscar prendas por nombre o código para el carrito (S2 §3.3.1). Solo trae las activas. */
export function useProductSearch(q: string) {
  return useQuery({
    queryKey: ['products', 'sale-search', q],
    queryFn: async () =>
      (await api.get<Page<Product>>('/products', { params: { q, pageSize: 10 } })).data,
    enabled: q !== '',
    placeholderData: keepPreviousData,
  })
}

/** La prenda elegida, con el stock de cada talle al día (S2 §3.3.2). */
export function useProduct(id: number | null) {
  return useQuery({
    queryKey: ['products', id],
    queryFn: async () => (await api.get<Product>(`/products/${id}`)).data,
    enabled: id !== null,
    retry: false,
  })
}

import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import type { ProductOwner, ProductPublic } from '@/shared/api/catalog'
import { api } from '@/shared/api/client'

/** Filtros de GET /products (contrato S2 §3.3.1). Los vacíos no se mandan. */
export interface StockFilters {
  q?: string
  categoryId?: number
  sizeId?: number
  color?: string
  /** Solo las variantes sin color. */
  noColor?: boolean
  /** Solo la jefa (el backend se lo ignora a la empleada). */
  includeInactive?: boolean
}

/** Respuesta paginada (contrato S2 §2). */
export interface Page<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

/** A la empleada le llega `ProductPublic`; a la jefa, `ProductOwner`. En esta pantalla se usa lo común. */
export type StockProduct = ProductPublic | ProductOwner

const PAGE_SIZE = 30

/** Listado de stock de a 30 prendas; "Ver más" pide la página siguiente. */
export function useStock(filters: StockFilters) {
  return useInfiniteQuery({
    queryKey: ['products', 'list', filters],
    queryFn: async ({ pageParam }) =>
      (
        await api.get<Page<StockProduct>>('/products', {
          params: {
            ...filters,
            includeInactive: filters.includeInactive ? 'true' : undefined,
            noColor: filters.noColor ? 'true' : undefined,
            page: pageParam,
            pageSize: PAGE_SIZE,
          },
        })
      ).data,
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    // Al cambiar un filtro se sigue viendo la lista anterior hasta que llega la nueva.
    placeholderData: keepPreviousData,
  })
}

/** GET /products/colors: los colores cargados, para el desplegable. */
export function useColors() {
  return useQuery({
    queryKey: ['products', 'colors'],
    queryFn: async () => (await api.get<string[]>('/products/colors')).data,
  })
}

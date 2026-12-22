import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import type { ProductOwner, ProductPublic } from '@/shared/api/catalog'
import { api } from '@/shared/api/client'
import type {
  LegacyStock,
  LegacyStockFilters,
  MovementFilters,
  Page,
  StockMovement,
  StockMovementInput,
} from './types'

/** Llamadas de movimientos de stock (contrato S4 §3.1 y §3.2) y lo de prendas que usa la pantalla (S2 §3.3). */

const PAGE_SIZE = 50

/** Historial, el más nuevo primero, de a 50 (§3.2, §8 #6); "Ver más" pide la página siguiente. */
export function useStockMovements(filters: MovementFilters) {
  return useInfiniteQuery({
    queryKey: ['stock-movements', filters],
    queryFn: async ({ pageParam }) =>
      (
        await api.get<Page<StockMovement>>('/stock-movements', {
          params: { ...filters, page: pageParam, pageSize: PAGE_SIZE },
        })
      ).data,
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    placeholderData: keepPreviousData,
    // Un 400 (por ejemplo, "desde" posterior a "hasta") no se arregla reintentando: se muestra enseguida.
    retry: false,
  })
}

/** Planilla vieja "ROPA STOCK" (§3.9.1), solo la jefa, de a 50 y en el orden de la planilla. */
export function useLegacyStock(filters: LegacyStockFilters) {
  return useInfiniteQuery({
    queryKey: ['legacy-stock', filters],
    queryFn: async ({ pageParam }) =>
      (
        await api.get<Page<LegacyStock>>('/legacy-stock', {
          params: { ...filters, page: pageParam, pageSize: PAGE_SIZE },
        })
      ).data,
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    placeholderData: keepPreviousData,
    retry: false,
  })
}

/**
 * Ingreso o ajuste (§3.1), solo la jefa. Después cambian el historial y el stock de las prendas, así que se
 * vuelven a pedir los dos.
 */
export function useCreateStockMovement() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: StockMovementInput) =>
      (await api.post<StockMovement[]>('/stock-movements', body)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['stock-movements'] })
      void queryClient.invalidateQueries({ queryKey: ['products'] })
    },
  })
}

// Lo que sigue es una copia de las consultas de prendas de `features/sales/api.ts` (decisión de jazmin en
// HU-12: un feature no importa de otro y no se cambia el código de ventas).

type Product = ProductPublic | ProductOwner

/** Buscar prendas por nombre o código (S2 §3.3.1). Solo trae las activas. */
export function useProductSearch(q: string) {
  return useQuery({
    queryKey: ['products', 'movement-search', q],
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

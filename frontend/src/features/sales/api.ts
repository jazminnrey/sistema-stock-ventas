import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import type { ProductOwner, ProductPublic } from '@/shared/api/catalog'
import { api } from '@/shared/api/client'
import type { SalesFilters } from './filters'
import type {
  CreateSaleBody,
  DaySummary,
  MonthlySales,
  Page,
  PriceList,
  Sale,
  SaleItemInput,
  SalePreview,
  SaleSummary,
  Seller,
} from './types'

/** Llamadas de ventas (contrato S3 §3) y lo de prendas que usa la venta (contrato S2 §3.3). */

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

/**
 * Precios y total del carrito con la lista del medio elegido, calculados por el backend (§3.1). Se vuelve
 * a pedir cada vez que cambia el carrito, la lista o las cuotas (con cuotas trae el valor de cada una; en un
 * pago mixto, sobre `creditAmount`, lo que va con crédito).
 */
export function usePreview(
  items: SaleItemInput[],
  priceList: PriceList,
  credit?: { installments: number; creditAmount?: number },
) {
  return useQuery({
    queryKey: ['sales', 'preview', priceList, credit, items],
    queryFn: async () =>
      (await api.post<SalePreview>('/sales/preview', { items, priceList, ...credit })).data,
    enabled: items.length > 0,
    placeholderData: keepPreviousData,
    retry: false,
  })
}

/** POST /sales (§3.2). Después de vender cambian el stock y las ventas del día. */
export function useCreateSale() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: CreateSaleBody) => (await api.post<Sale>('/sales', body)).data,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      void queryClient.invalidateQueries({ queryKey: ['sales'] })
    },
  })
}

/** POST /sales/:id/void (§3.5, solo jefa). Cambian la venta, las del día y el stock. */
export function useVoidSale(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (reason: string) =>
      (await api.post<Sale>(`/sales/${id}/void`, { reason })).data,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['sales'] })
      void queryClient.invalidateQueries({ queryKey: ['products'] })
    },
  })
}

const PAGE_SIZE = 30

/** GET /sales (S3 §3.3, ampliado en S4 §3.3): las de un día o un rango, con filtros, de a 30. */
export function useSales(f: SalesFilters) {
  return useInfiniteQuery({
    queryKey: ['sales', 'list', f],
    queryFn: async ({ pageParam }) =>
      (
        await api.get<Page<SaleSummary>>('/sales', {
          params: {
            from: f.from,
            to: f.to,
            sellerId: f.sellerId || undefined,
            method: f.method || undefined,
            channel: f.channel || undefined,
            status: f.status || undefined,
            page: pageParam,
            pageSize: PAGE_SIZE,
          },
        })
      ).data,
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    placeholderData: keepPreviousData,
    // Un rango al revés vuelve 400 enseguida: no tiene sentido reintentar.
    retry: false,
  })
}

/** GET /sales/summary (S4 §3.4): resumen de un día. Solo se pide cuando el filtro es un solo día. */
export function useDaySummary(date: string, enabled: boolean) {
  return useQuery({
    queryKey: ['sales', 'summary', date],
    queryFn: async () => (await api.get<DaySummary>('/sales/summary', { params: { date } })).data,
    enabled,
    placeholderData: keepPreviousData,
    retry: false,
  })
}

/** GET /sales/monthly (S4 §3.5, solo jefa): los 12 meses del año, sin anuladas. */
export function useMonthlySales(year: number, enabled = true) {
  return useQuery({
    queryKey: ['sales', 'monthly', year],
    queryFn: async () => (await api.get<MonthlySales>('/sales/monthly', { params: { year } })).data,
    enabled,
    placeholderData: keepPreviousData,
    retry: false,
  })
}

/** GET /users (S1 §3.3.1, solo jefa): las vendedoras del filtro, activas primero. */
export function useSellers(enabled: boolean) {
  return useQuery({
    queryKey: ['users'],
    queryFn: async () => (await api.get<Seller[]>('/users')).data,
    enabled,
  })
}

/** GET /sales/:id (§3.4). */
export function useSale(id: number) {
  return useQuery({
    queryKey: ['sales', 'detail', id],
    queryFn: async () => (await api.get<Sale>(`/sales/${id}`)).data,
    retry: false,
  })
}

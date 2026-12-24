import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import type { Page } from '@/shared/api/catalog'
import { api } from '@/shared/api/client'
import type { PriceList } from '@/shared/lib/payments'
import type { SalesFilters } from './filters'
import type {
  CreateSaleBody,
  DailySales,
  DaySummary,
  LegacySale,
  MonthlySales,
  Sale,
  SaleItemInput,
  SalePreview,
  SaleSummary,
  Seller,
} from './types'

/** Llamadas de ventas (contrato S3 §3). */

/**
 * Precios y total del carrito con la lista del medio elegido, calculados por el backend (§3.1). Se vuelve
 * a pedir cada vez que cambia el carrito, la lista o las cuotas (con cuotas trae el valor de cada una; en un
 * pago mixto, sobre `creditAmount`, lo que va con crédito).
 */
export function usePreview(
  items: SaleItemInput[],
  priceList: PriceList,
  credit?: { installments: number; creditAmount?: number },
  storeCreditId?: number,
) {
  return useQuery({
    queryKey: ['sales', 'preview', priceList, credit, storeCreditId, items],
    queryFn: async () =>
      (
        await api.post<SalePreview>('/sales/preview', {
          items,
          priceList,
          ...credit,
          storeCreditId,
        })
      ).data,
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
      void queryClient.invalidateQueries({ queryKey: ['cash'] })
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      void queryClient.invalidateQueries({ queryKey: ['sales'] })
      // El saldo a favor que se usó o que volvió.
      void queryClient.invalidateQueries({ queryKey: ['exchanges'] })
    },
  })
}

/** POST /sales/:id/void (§3.5, solo jefa). Cambian la venta, las del día y el stock. */
export function useVoidSale(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: {
      reason: string
      requestId?: string
      fictitiousCashPayment?: boolean
    }) => (await api.post<Sale | { review: true }>(`/sales/${id}/void`, body)).data,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['cash'] })
      void queryClient.invalidateQueries({ queryKey: ['sales'] })
      // El saldo a favor que se usó o que volvió.
      void queryClient.invalidateQueries({ queryKey: ['exchanges'] })
      void queryClient.invalidateQueries({ queryKey: ['products'] })
    },
  })
}

const PAGE_SIZE = 30

const listParams = (f: SalesFilters, page: number) => ({
  from: f.from,
  to: f.to,
  sellerId: f.sellerId || undefined,
  method: f.method || undefined,
  channel: f.channel || undefined,
  status: f.status || undefined,
  page,
  pageSize: PAGE_SIZE,
})

/** GET /sales (S3 §3.3, ampliado en S4 §3.3): las de un día o un rango, con filtros, de a 30. */
export function useSales(f: SalesFilters) {
  return useInfiniteQuery({
    queryKey: ['sales', 'list', f],
    queryFn: async ({ pageParam }) =>
      (await api.get<Page<SaleSummary>>('/sales', { params: listParams(f, pageParam) })).data,
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    placeholderData: keepPreviousData,
    // Un rango al revés vuelve 400 enseguida: no tiene sentido reintentar.
    retry: false,
  })
}

/** GET /sales/legacy (HU-31): las líneas de la planilla de esas fechas, con los mismos filtros. */
export function useLegacySales(f: SalesFilters) {
  return useInfiniteQuery({
    queryKey: ['sales', 'legacy', f],
    queryFn: async ({ pageParam }) =>
      (await api.get<Page<LegacySale>>('/sales/legacy', { params: listParams(f, pageParam) })).data,
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    placeholderData: keepPreviousData,
    retry: false,
  })
}

/** GET /sales/daily (HU-31, solo jefa): lo cobrado cada día de un mes (aaaa-mm). */
export function useDailySales(month: string) {
  return useQuery({
    queryKey: ['sales', 'daily', month],
    queryFn: async () => (await api.get<DailySales>('/sales/daily', { params: { month } })).data,
    placeholderData: keepPreviousData,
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

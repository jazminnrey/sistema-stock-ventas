import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import type { Page } from '@/shared/api/catalog'
import { api, apiErrorCode } from '@/shared/api/client'
import type {
  Candidate,
  CreateExchangeBody,
  Exchange,
  ExchangeInput,
  ExchangePreview,
  StoreCredit,
} from './types'

/** Llamadas de cambios y saldos (contrato S5 §3.2 a §3.6). */

const nextPage = (last: Page<unknown>) =>
  last.page * last.pageSize < last.total ? last.page + 1 : undefined

/** GET /exchanges/candidates (§3.2): las compras, por prenda, clienta o día; sin nada, las últimas. */
export function useCandidates(q: string, date: string) {
  return useInfiniteQuery({
    queryKey: ['exchanges', 'candidates', q, date],
    queryFn: async ({ pageParam }) =>
      (
        await api.get<Page<Candidate>>('/exchanges/candidates', {
          params: {
            q: q || undefined,
            date: date || undefined,
            page: pageParam,
            // Sin buscar, pocas: en el celular el resto del cambio queda más abajo.
            pageSize: q || date ? 20 : 5,
          },
        })
      ).data,
    initialPageParam: 1,
    getNextPageParam: nextPage,
    placeholderData: keepPreviousData,
    retry: false,
  })
}

/** POST /exchanges/preview (§3.3): la cuenta la hace el backend. `input` en `null`: falta elegir algo. */
export function useExchangePreview(input: ExchangeInput | null, enabled: boolean) {
  return useQuery({
    queryKey: ['exchanges', 'preview', input],
    queryFn: async () => (await api.post<ExchangePreview>('/exchanges/preview', input)).data,
    enabled: enabled && input !== null,
    placeholderData: keepPreviousData,
    retry: false,
  })
}

/**
 * POST /exchanges (§3.4). Cambian el stock, los resúmenes y lo que queda por cambiar. Si no hubo respuesta de
 * la API no se sabe si se guardó: no se refresca nada, para poder reintentar el mismo pedido.
 */
export function useCreateExchange() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: CreateExchangeBody) =>
      (await api.post<Exchange>('/exchanges', body)).data,
    onSettled: (_data, error) => {
      if (error && apiErrorCode(error) === null) return
      for (const key of ['cash', 'exchanges', 'sales', 'products', 'stock-movements']) {
        void queryClient.invalidateQueries({ queryKey: [key] })
      }
    },
  })
}

/** GET /exchanges/:id (§3.5). */
export function useExchange(id: number) {
  return useQuery({
    queryKey: ['exchanges', 'detail', id],
    queryFn: async () => (await api.get<Exchange>(`/exchanges/${id}`)).data,
    retry: false,
  })
}

/** GET /exchanges (§3.5, solo jefa). */
export function useExchanges(unlinked: boolean) {
  return useInfiniteQuery({
    queryKey: ['exchanges', 'list', unlinked],
    queryFn: async ({ pageParam }) =>
      (
        await api.get<Page<Exchange>>('/exchanges', {
          params: { unlinked: unlinked || undefined, page: pageParam },
        })
      ).data,
    initialPageParam: 1,
    getNextPageParam: nextPage,
    placeholderData: keepPreviousData,
  })
}

/** GET /store-credits (§3.6 y §7): por el nombre de la clienta. `usable`: solo los que se pueden usar hoy. */
export function useStoreCredits(q: string, usable = false) {
  return useInfiniteQuery({
    queryKey: ['exchanges', 'store-credits', q, usable],
    queryFn: async ({ pageParam }) =>
      (
        await api.get<Page<StoreCredit>>('/store-credits', {
          params: { q, usable: usable || undefined, page: pageParam },
        })
      ).data,
    initialPageParam: 1,
    getNextPageParam: nextPage,
    enabled: q !== '',
    placeholderData: keepPreviousData,
    retry: false,
  })
}

/** GET /store-credits/:id (§3.6): el que abre el detalle de un cambio. */
export function useStoreCredit(id: string) {
  return useQuery({
    queryKey: ['exchanges', 'store-credit', id],
    queryFn: async () => (await api.get<StoreCredit>(`/store-credits/${id}`)).data,
    enabled: id !== '',
    retry: false,
  })
}

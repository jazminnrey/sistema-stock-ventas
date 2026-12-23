import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import type { Page } from '@/shared/api/catalog'
import { api } from '@/shared/api/client'

export type LegacyTrialStatus =
  'ON_TRIAL' | 'PAID' | 'RETURNED' | 'ACCOUNT' | 'EXCHANGE' | 'UNCLEAR'
export interface LegacyTrial {
  id: number
  /** aaaa-mm-dd. */
  date: string | null
  seller: string
  code: string
  description: string
  quantity: string
  price: number | null
  customer: string
  observation: string
  status: LegacyTrialStatus
}
/** Una clienta de Córdoba o una empleada. */
export type TrialOrigin = 'CORDOBA' | 'STORE'
type TrialPage = Page<LegacyTrial> & { counts: Record<LegacyTrialStatus, number> }

/** GET /legacy-trials (HU-31): hoja CORDOBA de antes de la app, la más nueva primero. Solo lectura. */
export function useLegacyTrials(
  status: LegacyTrialStatus | '',
  origin: TrialOrigin | '',
  q: string,
) {
  return useInfiniteQuery({
    queryKey: ['legacy-trials', status, origin, q],
    queryFn: async ({ pageParam }) =>
      (
        await api.get<TrialPage>('/legacy-trials', {
          params: {
            status: status || undefined,
            origin: origin || undefined,
            q: q || undefined,
            page: pageParam,
          },
        })
      ).data,
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    placeholderData: keepPreviousData,
  })
}

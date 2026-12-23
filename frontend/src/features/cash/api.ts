import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/shared/api/client'
import { useSession } from '@/features/auth/session-context'
import type { Alert, CashState, Command } from './types'

export function useCash() {
  const { user } = useSession()
  return useQuery({
    queryKey: ['cash', user?.id, user?.role],
    enabled: !!user,
    queryFn: async () => (await api.get<CashState>('/cash/status')).data,
    refetchInterval: (q) => (q.state.data?.enabled ? 20000 : 60000),
    refetchOnWindowFocus: 'always',
    retry: 1,
  })
}
export function useAlerts() {
  const { user } = useSession()
  return useQuery({
    queryKey: ['cash', 'alerts', user?.id],
    enabled: user?.role === 'OWNER',
    queryFn: async () => (await api.get<{ items: Alert[] }>('/cash/alerts')).data.items,
    refetchInterval: 20000,
  })
}
export function useCashAction() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ path, body, requestId }: Command) =>
      (await api.post<{ status?: string; id?: number }>('/cash/' + path, { ...body, requestId }))
        .data,
    onSettled: () => client.invalidateQueries({ queryKey: ['cash'] }),
  })
}

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/shared/api/client'
import { useSession } from '@/features/auth/session-context'
import type { PaymentMethod } from '@/shared/lib/payments'
export type Customer = { id: number; name: string; phone: string | null }
export type Entry = {
  id: number
  customer: Customer
  createdAt: string
  description: string
  kind: 'RESERVATION' | 'ACCOUNT' | 'UNKNOWN'
  status: 'PENDING' | 'PAID' | 'CANCELLED'
  legacy: boolean
  total: number
  paid: number
  balance: number
  saleId: number | null
  credit: { id: number; expiresOn: string } | null
  originalPayments: string | null
  payments: {
    id: number
    amount: number
    method: PaymentMethod
    createdAt: string
    installments?: number
  }[]
}
export type Command = { path: string; summary: string; data: Record<string, unknown> }
export function useReservationsEnabled() {
  return useQuery({
    queryKey: ['reservations-enabled'],
    queryFn: async () => (await api.get<{ enabled: boolean }>('/reservations/status')).data,
    staleTime: 60000,
  })
}
export function useRecords<T>(path: string, enabled: boolean) {
  const { user } = useSession()
  return useQuery({
    queryKey: ['reservations', user?.id, path],
    enabled,
    queryFn: async () => (await api.get<T[]>('/reservations' + path)).data,
  })
}
export function useOperation() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (cmd: Command) =>
      (
        await api.post<{
          id: number
          status?: string
          balance?: number
          creditId?: number
          saleId?: number
        }>('/reservations' + cmd.path, cmd.data)
      ).data,
    onSettled: async () => {
      await Promise.all(
        ['cash', 'reservations', 'sales', 'products', 'stock-movements'].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      )
    },
  })
}

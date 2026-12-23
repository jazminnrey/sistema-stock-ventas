import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/shared/api/client'
import { useSession } from '@/features/auth/session-context'
import type { PaymentMethod } from '@/shared/lib/payments'
// cashPrice: empleada que saca fiado a precio efectivo (la marca la jefa, contrato S7).
export type Customer = { id: number; name: string; phone: string | null; cashPrice: boolean }
export type Entry = {
  id: number
  customer: Customer
  createdAt: string
  description: string
  kind: 'RESERVATION' | 'ACCOUNT' | 'UNKNOWN' | 'TRIAL'
  // RETURNED: prenda a prueba que la clienta devolvió.
  status: 'PENDING' | 'PAID' | 'CANCELLED' | 'RETURNED'
  channel: 'STORE' | 'CORDOBA'
  legacy: boolean
  /** A prueba que venía anotada en la planilla (HU-31): la hora no se sabe. */
  fromSheet?: boolean
  total: number
  paid: number
  balance: number
  saleId: number | null
  // Solo señas: cuándo y quién entregó la prenda (puede ser antes de terminar de pagarla).
  deliveredAt: string | null
  deliveredBy: { id: number; name: string } | null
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
export type Kind = 'RESERVATION' | 'ACCOUNT' | 'TRIAL'
export type Debtor = { customer: Customer; debt: number; count: number; oldest: string }
export type CustomerDetail = Customer & { debt: number; records: Entry[] }
export type Quote = {
  total: number
  lines: { variantId: number; unitPrice: number; label: string; quantity: number }[]
}
/**
 * Precio de una seña (efectivo sin promo), de una cuenta (tarjeta normal, o efectivo si la ficha paga a precio
 * efectivo) o de una prenda a prueba (efectivo o promo). Lo calcula el backend.
 */
export function useQuote(
  kind: Kind,
  items: { variantId: number; quantity: number }[],
  customerId = 0,
) {
  return useQuery({
    queryKey: ['reservations', 'preview', kind, items, customerId],
    enabled: items.length > 0,
    retry: false,
    queryFn: async () =>
      (
        await api.post<Quote>('/reservations/preview', {
          kind,
          items,
          ...(customerId > 0 && { customerId }),
        })
      ).data,
  })
}
export function useCustomerDetail(id: number | null) {
  const { user } = useSession()
  return useQuery({
    queryKey: ['reservations', user?.id, 'customer', id],
    enabled: id !== null,
    queryFn: async () => (await api.get<CustomerDetail>('/reservations/customers/' + id)).data,
  })
}
export function useUpdateCustomer() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      ...body
    }: {
      id: number
      name?: string
      phone?: string
      cashPrice?: boolean
    }) => (await api.patch<Customer>('/reservations/customers/' + id, body)).data,
    onSettled: () => client.invalidateQueries({ queryKey: ['reservations'] }),
  })
}

/**
 * Medios para cobrar una cuenta o una prenda a prueba. "Descontado del sueldo" solo lo ve la jefa, y solo en
 * las fichas con precio efectivo (contrato S7); el backend igual lo controla.
 */
export function bookingMethods(payroll: boolean, credit = true): PaymentMethod[] {
  const base: PaymentMethod[] = credit
    ? ['CASH', 'DEBIT', 'CREDIT', 'TRANSFER', 'QR']
    : ['CASH', 'DEBIT', 'TRANSFER', 'QR']
  return payroll ? [...base, 'PAYROLL'] : base
}

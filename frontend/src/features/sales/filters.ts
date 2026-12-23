import type { PaymentMethod } from '@/shared/lib/payments'
import type { SaleChannel, SaleStatus } from './types'

/**
 * Filtros de la lista de ventas (contrato S4 §3.3), guardados en la URL para que "Volver" desde el detalle
 * vuelva a lo mismo: `?desde=&hasta=&vendedora=&medio=&origen=&estado=`. `?fecha=` (del Sprint 3) sigue
 * andando: es desde = hasta = ese día. Sin fechas: hoy.
 */
export interface SalesFilters {
  from: string
  to: string
  /** "" = todas. */
  sellerId: string
  method: PaymentMethod | ''
  channel: SaleChannel | ''
  status: SaleStatus | ''
}

const DAY = /^\d{4}-\d{2}-\d{2}$/
const METHODS: PaymentMethod[] = ['CASH', 'DEBIT', 'CREDIT', 'TRANSFER', 'QR']
const CHANNELS: SaleChannel[] = ['STORE', 'CORDOBA']
const STATUSES: SaleStatus[] = ['COMPLETED', 'VOIDED']

const day = (value: string | null) => (value && DAY.test(value) ? value : null)
const oneOf = <T extends string>(value: string | null, options: T[]): T | '' =>
  options.includes(value as T) ? (value as T) : ''

export function readFilters(params: URLSearchParams, today: string): SalesFilters {
  const date = day(params.get('fecha'))
  const from = date ?? day(params.get('desde'))
  const to = date ?? day(params.get('hasta'))
  const seller = params.get('vendedora') ?? ''
  return {
    // Con una sola de las dos, la otra es el mismo día (como la API).
    from: from ?? to ?? today,
    to: to ?? from ?? today,
    sellerId: /^\d+$/.test(seller) ? seller : '',
    method: oneOf(params.get('medio'), METHODS),
    channel: oneOf(params.get('origen'), CHANNELS),
    status: oneOf(params.get('estado'), STATUSES),
  }
}

/** Solo lo que no es lo de siempre: la lista de hoy sin filtros queda en `/ventas`. */
export function writeFilters(f: SalesFilters, today: string): Record<string, string> {
  const params: Record<string, string> = {}
  if (f.from !== today || f.to !== today) {
    params.desde = f.from
    params.hasta = f.to
  }
  if (f.sellerId) params.vendedora = f.sellerId
  if (f.method) params.medio = f.method
  if (f.channel) params.origen = f.channel
  if (f.status) params.estado = f.status
  return params
}

/** ¿Hay algún filtro además de las fechas? */
export const hasOtherFilters = (f: SalesFilters) =>
  f.sellerId !== '' || f.method !== '' || f.channel !== '' || f.status !== ''

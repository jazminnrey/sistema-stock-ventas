import type { PaymentMethod } from './types'

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: 'Efectivo',
  DEBIT: 'Débito',
  CREDIT: 'Crédito',
  TRANSFER: 'Transferencia',
  QR: 'QR',
}

/** Medios que se pueden elegir hoy (HU-07). El crédito llega con HU-08. */
export const METHODS: PaymentMethod[] = ['CASH', 'DEBIT', 'TRANSFER', 'QR']

/** "M" o "M · Negro". */
export const sizeAndColor = (size: string, color: string) => (color ? `${size} · ${color}` : size)

export const garments = (n: number) => (n === 1 ? '1 prenda' : `${n} prendas`)

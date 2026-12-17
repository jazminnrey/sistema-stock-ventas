import type { PaymentMethod, PriceList } from './types'

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: 'Efectivo',
  DEBIT: 'Débito',
  CREDIT: 'Crédito',
  TRANSFER: 'Transferencia',
  QR: 'QR',
}

/** Medios de pago en el orden de la demo (sin vales: contrato S3 §8 #2). */
export const METHODS: PaymentMethod[] = ['CASH', 'TRANSFER', 'QR', 'DEBIT', 'CREDIT']

/** Cuotas del crédito, todas al mismo precio tarjeta (contrato S3 §9 P1). */
export const INSTALLMENTS = [1, 3, 6] as const
export type Installments = (typeof INSTALLMENTS)[number]

/** "1 cuota" o "3 cuotas". */
export const installmentsText = (n: number) => (n === 1 ? '1 cuota' : `${n} cuotas`)

/** "Crédito en 1 cuota" o "Crédito en 3 cuotas". El valor de la cuota va al lado, en la columna del monto. */
export const creditText = (installments: number) => `Crédito en ${installmentsText(installments)}`

/**
 * Qué lista de precios pide la pantalla al preview según el medio elegido (contrato S3 §3.2). Solo elige la
 * lista; los precios los calcula el backend.
 */
export const priceListOf = (method: PaymentMethod): PriceList =>
  method === 'CREDIT' ? 'CARD' : 'CASH'

/** "M" o "M · Negro". */
export const sizeAndColor = (size: string, color: string) => (color ? `${size} · ${color}` : size)

export const garments = (n: number) => (n === 1 ? '1 prenda' : `${n} prendas`)

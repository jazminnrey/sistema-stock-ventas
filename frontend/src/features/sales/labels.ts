import type { PaymentMethod } from './types'

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: 'Efectivo',
  DEBIT: 'Débito',
  CREDIT: 'Crédito',
  TRANSFER: 'Transferencia',
  QR: 'QR',
}

/** Medios de pago en el orden de la demo (sin vales: contrato S3 §8 #2). */
export const METHODS: PaymentMethod[] = ['CASH', 'TRANSFER', 'QR', 'DEBIT', 'CREDIT']

/** Con una prenda "solo contado" se paga solo con estos, solos o juntos (contrato S4 §3.11.1). */
export const CASH_ONLY_METHODS: PaymentMethod[] = ['CASH', 'QR']

/** Cuotas del crédito, todas al mismo precio tarjeta (contrato S3 §9 P1). */
export const INSTALLMENTS = [1, 3, 6] as const
export type Installments = (typeof INSTALLMENTS)[number]

/** "1 cuota" o "3 cuotas". */
export const installmentsText = (n: number) => (n === 1 ? '1 cuota' : `${n} cuotas`)

/** "Crédito en 1 cuota" o "Crédito en 3 cuotas". El valor de la cuota va al lado, en la columna del monto. */
export const creditText = (installments: number) => `Crédito en ${installmentsText(installments)}`

/** "M" o "M · Negro". */
export const sizeAndColor = (size: string, color: string) => (color ? `${size} · ${color}` : size)

export const garments = (n: number) => (n === 1 ? '1 prenda' : `${n} prendas`)

/** Opciones del filtro Origen (como en el historial de stock). */
export const CHANNEL_OPTIONS = [
  { value: 'STORE', label: 'Local' },
  { value: 'CORDOBA', label: 'Córdoba' },
] as const

/** Opciones del filtro Estado. */
export const STATUS_OPTIONS = [
  { value: 'COMPLETED', label: 'Completadas' },
  { value: 'VOIDED', label: 'Anuladas' },
] as const

/** "1 venta" o "3 ventas". */
export const salesText = (n: number) => (n === 1 ? '1 venta' : `${n} ventas`)

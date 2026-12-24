/** Medios de pago: lo que comparten la venta (contrato S3 §2) y la diferencia de un cambio (S5 §2). */

export type PriceList = 'CASH' | 'CARD'
// PAYROLL (descontado del sueldo) solo aparece en cuentas y prendas a prueba de las empleadas (contrato S7).
export type PaymentMethod = 'CASH' | 'DEBIT' | 'CREDIT' | 'TRANSFER' | 'QR' | 'PAYROLL'

export interface SalePaymentInput {
  method: PaymentMethod
  amount: number
  installments?: 1 | 3 | 6
  reference?: string
}

export interface SalePayment {
  id: number
  method: PaymentMethod
  amount: number
  installments: 1 | 3 | 6 | null
  /** Con crédito: valor de cada cuota en pesos, solo para mostrar (§8 #14). */
  installmentAmount: number | null
  reference: string | null
}

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: 'Efectivo',
  DEBIT: 'Débito',
  CREDIT: 'Crédito',
  TRANSFER: 'Transferencia',
  QR: 'QR',
  PAYROLL: 'Descontado del sueldo',
}

/** Medios de pago en el orden de la demo (sin vales: contrato S3 §8 #2). */
export const METHODS: PaymentMethod[] = ['CASH', 'TRANSFER', 'QR', 'DEBIT', 'CREDIT']

/** Con una prenda "solo contado" se paga con estos, solos o juntos: todos menos crédito (contrato S4 §3.11.1). */
export const CASH_ONLY_METHODS: PaymentMethod[] = ['CASH', 'TRANSFER', 'QR', 'DEBIT']

/** Cuotas del crédito, todas al mismo precio tarjeta (contrato S3 §9 P1). */
export const INSTALLMENTS = [1, 3, 6] as const
export type Installments = (typeof INSTALLMENTS)[number]

/** "1 cuota" o "3 cuotas". */
export const installmentsText = (n: number) => (n === 1 ? '1 cuota' : `${n} cuotas`)

/** "Crédito en 1 cuota" o "Crédito en 3 cuotas". El valor de la cuota va al lado, en la columna del monto. */
export const creditText = (installments: number) => `Crédito en ${installmentsText(installments)}`

/** "M" o "M · Negro". */
export const sizeAndColor = (size: string, color: string) => (color ? `${size} · ${color}` : size)

/** "Efectivo + Saldo a favor": con qué se pagó una venta, para las listas. */
export const methodsText = (methods: PaymentMethod[], usesStoreCredit = false) =>
  [...methods.map((m) => METHOD_LABEL[m]), ...(usesStoreCredit ? ['Saldo a favor'] : [])].join(
    ' + ',
  )

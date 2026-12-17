/** Tipos de ventas, idénticos al contrato S3 §2. */

export type SaleChannel = 'STORE' | 'CORDOBA'
export type SaleStatus = 'COMPLETED' | 'VOIDED'
export type PriceList = 'CASH' | 'CARD'
export type PaymentMethod = 'CASH' | 'DEBIT' | 'CREDIT' | 'TRANSFER' | 'QR'

export interface SaleItemInput {
  variantId: number
  quantity: number
}

export interface SalePaymentInput {
  method: PaymentMethod
  amount: number
  installments?: 1 | 3 | 6
  reference?: string
}

export interface CreateSaleBody {
  items: SaleItemInput[]
  payments: SalePaymentInput[]
  channel?: SaleChannel
  notes?: string
}

interface Person {
  id: number
  name: string
}

export interface SaleItem {
  id: number
  variantId: number
  product: { id: number; code: string; name: string }
  size: { id: number; label: string }
  /** "" = sin color. */
  color: string
  quantity: number
  unitPrice: number
  lineTotal: number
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

export interface Sale {
  id: number
  channel: SaleChannel
  status: SaleStatus
  priceList: PriceList
  total: number
  notes: string | null
  seller: Person
  createdAt: string
  items: SaleItem[]
  payments: SalePayment[]
  voidedAt: string | null
  voidedBy: Person | null
  voidReason: string | null
}

export interface SaleSummary {
  id: number
  channel: SaleChannel
  status: SaleStatus
  total: number
  seller: Person
  createdAt: string
  /** Suma de las cantidades. */
  itemCount: number
  methods: PaymentMethod[]
}

export interface SalePreview {
  priceList: PriceList
  /** `available` = stock actual de la variante. */
  items: (Omit<SaleItem, 'id'> & { available: number })[]
  total: number
  /** Si se pidieron cuotas: valor de cada una en pesos (§8 #14). */
  installmentAmount: number | null
}

/** Respuesta paginada (contrato S2 §2). */
export interface Page<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

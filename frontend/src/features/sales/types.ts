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

/** Resumen del día (contrato S4 §2, §3.4). */
export interface DaySummary {
  /** aaaa-mm-dd, hora de Argentina. */
  date: string
  /** Suma de los pagos de las ventas no anuladas. */
  total: number
  /** Ventas no anuladas. */
  salesCount: number
  /** Los 5 medios, también en 0. */
  byMethod: { method: PaymentMethod; amount: number; count: number }[]
  /** STORE y CORDOBA. */
  byChannel: { channel: SaleChannel; amount: number; count: number }[]
  /** Anuladas de ese día, aparte. */
  voided: { count: number; amount: number }
}

/** Una usuaria de la lista de GET /users (contrato S1 §3.3.1), para el filtro Vendedora (solo jefa). */
export interface Seller {
  id: number
  name: string
  active: boolean
}

/** Un mes de "Ventas por mes" (contrato S4 §2, `MonthSummary`; HU-14). */
export interface MonthSummary {
  /** aaaa-mm. */
  month: string
  total: number
  salesCount: number
  /** total ÷ salesCount, redondeado a pesos; null sin ventas. */
  averageTicket: number | null
  /** Contra el mes anterior, entero; null si el anterior es 0 o el mes todavía no empezó. */
  changePct: number | null
  /** Los 5 medios, también en 0. */
  byMethod: { method: PaymentMethod; amount: number }[]
  cordoba: { count: number; amount: number }
}

/** GET /sales/monthly (contrato S4 §3.5). */
export interface MonthlySales {
  year: number
  months: MonthSummary[]
}

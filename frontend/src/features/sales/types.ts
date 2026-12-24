/** Tipos de ventas, idénticos al contrato S3 §2. */

import type { PaymentMethod, PriceList, SalePayment, SalePaymentInput } from '@/shared/lib/payments'

export type SaleChannel = 'STORE' | 'CORDOBA'
export type SaleStatus = 'COMPLETED' | 'VOIDED'
export interface SaleItemInput {
  variantId: number
  quantity: number
}

export interface CreateSaleBody {
  requestId?: string
  cashSessionId?: number
  items: SaleItemInput[]
  payments: SalePaymentInput[]
  /** El saldo a favor y lo que se gasta de él, según el preview (contrato S5 §7). */
  storeCredit?: { id: number; amount: number }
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
  /** Cambios hechos sobre esta venta (contrato S5 §3.7). */
  exchanges: { id: number; createdAt: string }[]
  /** Lo que cubrió un saldo a favor y lo que se gastó de él (contrato S5 §7). */
  storeCredit?: { id: number; holderName: string; covered: number; used: number } | null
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
  /** Se pagó, entera o en parte, con saldo a favor. Falta mientras se publica el backend nuevo. */
  usesStoreCredit?: boolean
}

export interface SalePreview {
  priceList: PriceList
  /** `available` = stock actual de la variante. */
  items: (Omit<SaleItem, 'id'> & { available: number })[]
  total: number
  /** Lo que falta cobrar después del saldo a favor. Falta mientras se publica el backend nuevo. */
  amountDue?: number
  storeCredit?: {
    id: number
    holderName: string
    /** aaaa-mm-dd, inclusive. */
    expiresOn: string
    available: number
    covered: number
    /** Lo que se gasta del saldo: puede ser más que `covered` (contrato S5 §7.2). */
    used: number
    remaining: number
  } | null
  /** Si se pidieron cuotas: valor de cada una en pesos (§8 #14). */
  installmentAmount: number | null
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
  /** Cambios y la diferencia cobrada, que ya suma en el total y en su medio (contrato S5 §3.7). */
  exchanges: { count: number; collected: number }
  /** Descontado del sueldo (contrato S7): suma en el total y va aparte, no en byMethod. */
  payroll: { count: number; amount: number }
  /** Lo cubierto con saldo a favor (contrato S5 §7): no suma, ya se había cobrado. */
  storeCredit?: { count: number; amount: number }
  /** Lo de la planilla (HU-31), que ya suma en el total. Falta mientras se publica el backend nuevo. */
  legacy?: LegacyTotals
  /** Pagos de cuentas y señas que vinieron de la planilla, que ya suman en el total (HU-31). */
  oldDebts?: { count: number; collected: number }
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
  /** Cambios y la diferencia cobrada, que ya suma en el total y en su medio (contrato S5 §3.7). */
  exchanges: { count: number; collected: number }
  /** Descontado del sueldo (contrato S7): suma en el total y va aparte. */
  payroll: { amount: number }
  /** Lo de la planilla (HU-31), que ya suma en el total. Falta mientras se publica el backend nuevo. */
  legacy?: LegacyTotals
  /** Pagos de cuentas y señas que vinieron de la planilla, que ya suman en el total (HU-31). */
  oldDebts?: { count: number; collected: number }
}

/** GET /sales/monthly (contrato S4 §3.5). */
export interface MonthlySales {
  year: number
  months: MonthSummary[]
}

export interface LegacyTotals {
  /** Prendas: la planilla no dice cuántas ventas fueron. */
  garments: number
  collected: number
  /** Parte sin medio de pago en la planilla. */
  unknownMethod: number
}

/** Una línea de la planilla (HU-31): una prenda o un cobro. */
export interface LegacySale {
  id: number
  /** aaaa-mm-dd; la planilla no guarda la hora. */
  date: string
  seller: string
  kind: 'SALE' | 'ACCOUNT' | 'DEPOSIT' | 'ACCOUNT_PAYMENT' | 'EXCHANGE_DIFFERENCE'
  code: string | null
  description: string
  quantity: number | null
  amount: number
  collected: number
  note: string | null
  payments: { method: PaymentMethod | null; amount: number }[]
}

/** GET /sales/daily (HU-31): los días con movimiento de un mes, del más nuevo al más viejo. */
export interface DailySales {
  month: string
  days: { date: string; total: number; salesCount: number; legacyGarments: number }[]
}

/** Tipos de cambios y saldos, idénticos al contrato S5 §2. */

import type { PriceList, SalePayment, SalePaymentInput } from '@/shared/lib/payments'

/** Cómo se cobró una línea de venta. `null` = venta anterior a HU-26: no se sabe. */
export type PriceKind = 'REGULAR' | 'PROMO' | 'QUANTITY' | 'CASH_ONLY'
export type CandidateStatus = 'ELIGIBLE' | 'UNKNOWN' | 'EXCLUDED' | 'EXPIRED' | 'EXCHANGED'

export interface ExchangeVariant {
  id: number
  product: { id: number; code: string; name: string }
  size: { id: number; label: string }
  /** "" = sin color. */
  color: string
}

export interface Candidate {
  saleId: number
  saleItemId: number
  createdAt: string
  /** Solo las compras a cuenta o con seña tienen clienta. */
  customerName: string | null
  variant: ExchangeVariant
  quantity: number
  /** Las que todavía se pueden cambiar. */
  remainingQuantity: number
  unitPrice: number
  priceKind: PriceKind | null
  /** Último día para cambiar, aaaa-mm-dd. */
  lastDay: string
  status: CandidateStatus
}

export interface ExchangeInput {
  /** `null` = sin venta identificada. */
  saleId: number | null
  returns:
    | { saleItemId: number; quantity: number }[]
    | { variantId: number; quantity: number; recognizedUnitPrice: number }[]
  deliveries: { variantId: number; quantity: number }[]
  /** `null` solo sin entregas. */
  priceList: PriceList | null
}

export interface CreateExchangeBody extends ExchangeInput {
  cashSessionId?: number
  requestId: string
  reason: string
  amountDue: number
  creditToIssue: number
  payments: SalePaymentInput[]
  holder?: { name: string; phone: string }
}

export interface ExchangeLine {
  variant: ExchangeVariant
  quantity: number
  unitPrice: number
  lineTotal: number
}

export interface ExchangePreview {
  saleId: number | null
  priceList: PriceList | null
  returns: (ExchangeLine & { saleItemId: number | null })[]
  deliveries: (ExchangeLine & { available: number })[]
  returnedTotal: number
  deliveredTotal: number
  amountDue: number
  creditToIssue: number
}

export interface Exchange {
  id: number
  saleId: number | null
  reason: string
  user: { id: number; name: string }
  createdAt: string
  priceList: PriceList | null
  returns: (ExchangeLine & { saleItemId: number | null })[]
  deliveries: ExchangeLine[]
  returnedTotal: number
  deliveredTotal: number
  amountDue: number
  creditIssued: number
  payments: SalePayment[]
  storeCredit: { id: number; originalAmount: number; expiresOn: string } | null
}

export interface StoreCredit {
  /** El número que va en el papel. */
  id: number
  exchangeId: number | null
  reservationId?: number
  holderName: string
  /** Solo le llega a la jefa. */
  holderPhone?: string
  originalAmount: number
  availableAmount: number
  issuedAt: string
  issuedBy: { id: number; name: string }
  /** aaaa-mm-dd, inclusive. */
  expiresOn: string
  status: 'AVAILABLE' | 'EXPIRED' | 'USED'
  /** Las ventas en las que se usó, sin las anuladas. Falta mientras se publica el backend nuevo. */
  uses?: {
    saleId: number
    amount: number
    createdAt: string
    seller: { id: number; name: string }
  }[]
}

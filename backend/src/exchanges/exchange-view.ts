import { PriceKind, type PriceList, Prisma, UserRole } from '@prisma/client';
import { fromDateColumn } from '../closed-days/business-days.js';
import { type SalePaymentView, toPaymentView } from '../sales/sale-view.js';
import { sum } from '../sales/pricing.js';
import { unspent, VALID_USES } from '../sales/store-credit.js';

export const VARIANT_SELECT = {
  id: true,
  color: true,
  product: { select: { id: true, code: true, name: true } },
  size: { select: { id: true, label: true } },
} satisfies Prisma.ProductVariantSelect;

export type ExchangeVariantView = Prisma.ProductVariantGetPayload<{
  select: typeof VARIANT_SELECT;
}>;

export const EXCHANGE_INCLUDE = {
  user: { select: { id: true, name: true } },
  returns: {
    include: { variant: { select: VARIANT_SELECT } },
    orderBy: { id: 'asc' },
  },
  deliveries: {
    include: { variant: { select: VARIANT_SELECT } },
    orderBy: { id: 'asc' },
  },
  payments: { orderBy: { id: 'asc' } },
  storeCredit: { select: { id: true, originalAmount: true, expiresOn: true } },
} satisfies Prisma.ExchangeInclude;

export interface ExchangeLineView {
  variant: ExchangeVariantView;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

/** Contrato S5 §2, `Exchange`. Sin nombre ni teléfono de la clienta (§3.5). */
export interface ExchangeView {
  id: number;
  saleId: number | null;
  reason: string;
  user: { id: number; name: string };
  createdAt: string;
  priceList: PriceList | null;
  returns: (ExchangeLineView & { saleItemId: number | null })[];
  deliveries: ExchangeLineView[];
  returnedTotal: number;
  deliveredTotal: number;
  amountDue: number;
  creditIssued: number;
  payments: SalePaymentView[];
  storeCredit: { id: number; originalAmount: number; expiresOn: string } | null;
}

/** Contrato S5 §2, `ExchangePreview`. */
export interface ExchangePreviewView {
  saleId: number | null;
  priceList: PriceList | null;
  returns: (ExchangeLineView & { saleItemId: number | null })[];
  deliveries: (ExchangeLineView & { available: number })[];
  returnedTotal: number;
  deliveredTotal: number;
  amountDue: number;
  creditToIssue: number;
}

export type CandidateStatus =
  'ELIGIBLE' | 'UNKNOWN' | 'EXCLUDED' | 'EXPIRED' | 'EXCHANGED';

/** Contrato S5 §2, `Candidate`. */
export interface CandidateView {
  saleId: number;
  saleItemId: number;
  createdAt: string;
  /** Solo las ventas que salieron de una cuenta o una seña tienen clienta. */
  customerName: string | null;
  variant: ExchangeVariantView;
  quantity: number;
  remainingQuantity: number;
  unitPrice: number;
  priceKind: PriceKind | null;
  lastDay: string;
  status: CandidateStatus;
}

/** Solo lo cobrado a precio normal tiene cambio; `null` es una venta anterior: no se sabe (§8 #3 y #8). */
export function hasExchange(priceKind: PriceKind | null): boolean {
  return priceKind === null || priceKind === PriceKind.REGULAR;
}

/** Si se cumplen varios motivos, gana el primero de este orden (§3.2). */
export function candidateStatus(
  line: { priceKind: PriceKind | null; remaining: number; lastDay: string },
  today: string,
): CandidateStatus {
  if (line.remaining === 0) return 'EXCHANGED';
  if (!hasExchange(line.priceKind)) return 'EXCLUDED';
  if (today > line.lastDay) return 'EXPIRED';
  return line.priceKind === null ? 'UNKNOWN' : 'ELIGIBLE';
}

const toLine = (line: {
  variant: ExchangeVariantView;
  quantity: number;
  unitPrice: Prisma.Decimal;
  lineTotal: Prisma.Decimal;
}): ExchangeLineView => ({
  variant: line.variant,
  quantity: line.quantity,
  unitPrice: line.unitPrice.toNumber(),
  lineTotal: line.lineTotal.toNumber(),
});

export function toExchangeView(
  row: Prisma.ExchangeGetPayload<{ include: typeof EXCHANGE_INCLUDE }>,
): ExchangeView {
  const credit = row.storeCredit;
  return {
    id: row.id,
    saleId: row.saleId,
    reason: row.reason,
    user: row.user,
    createdAt: row.createdAt.toISOString(),
    priceList: row.priceList,
    returns: row.returns.map((r) => ({
      saleItemId: r.saleItemId,
      ...toLine(r),
    })),
    deliveries: row.deliveries.map(toLine),
    returnedTotal: row.returnedTotal.toNumber(),
    deliveredTotal: row.deliveredTotal.toNumber(),
    amountDue: sum(row.payments.map((p) => p.amount)).toNumber(),
    creditIssued: credit ? credit.originalAmount.toNumber() : 0,
    payments: row.payments.map(toPaymentView),
    storeCredit: credit && {
      id: credit.id,
      originalAmount: credit.originalAmount.toNumber(),
      expiresOn: fromDateColumn(credit.expiresOn),
    },
  };
}

/** Contrato S5 §2, `StoreCredit`. */
export interface StoreCreditView {
  id: number;
  exchangeId: number | null;
  reservationId?: number;
  holderName: string;
  /** Solo para la jefa. */
  holderPhone?: string;
  originalAmount: number;
  availableAmount: number;
  issuedAt: string;
  issuedBy: { id: number; name: string };
  expiresOn: string;
  status: 'AVAILABLE' | 'EXPIRED' | 'USED';
  /** Las ventas en las que se usó, sin las anuladas (contrato S5 §7). */
  uses: {
    saleId: number;
    amount: number;
    createdAt: string;
    seller: { id: number; name: string };
  }[];
}

export const STORE_CREDIT_INCLUDE = {
  issuedBy: { select: { id: true, name: true } },
  uses: {
    ...VALID_USES,
    include: {
      sale: {
        select: {
          createdAt: true,
          seller: { select: { id: true, name: true } },
        },
      },
    },
  },
} satisfies Prisma.StoreCreditInclude;

export function toStoreCreditView(
  row: Prisma.StoreCreditGetPayload<{ include: typeof STORE_CREDIT_INCLUDE }>,
  role: UserRole,
  today: string,
): StoreCreditView {
  const expiresOn = fromDateColumn(row.expiresOn);
  const expired = today > expiresOn;
  const left = unspent(row).toNumber();
  return {
    id: row.id,
    exchangeId: row.exchangeId,
    ...(row.reservationId ? { reservationId: row.reservationId } : {}),
    holderName: row.holderName,
    ...(role === UserRole.OWNER ? { holderPhone: row.holderPhone } : {}),
    originalAmount: row.originalAmount.toNumber(),
    availableAmount: expired ? 0 : left,
    issuedAt: row.issuedAt.toISOString(),
    issuedBy: row.issuedBy,
    expiresOn,
    status: left <= 0 ? 'USED' : expired ? 'EXPIRED' : 'AVAILABLE',
    uses: row.uses.map((u) => ({
      saleId: u.saleId,
      amount: u.amount.toNumber(),
      createdAt: u.sale.createdAt.toISOString(),
      seller: u.sale.seller,
    })),
  };
}

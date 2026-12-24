import type {
  PaymentMethod,
  Prisma,
  PriceList,
  SaleChannel,
  SaleStatus,
} from '@prisma/client';
import { installmentAmount, sum } from './pricing.js';

/** Lo que se lee de la base para armar una venta (contrato S3 §2, `Sale`). */
export const SALE_INCLUDE = {
  seller: { select: { id: true, name: true } },
  voidedBy: { select: { id: true, name: true } },
  items: {
    orderBy: { id: 'asc' },
    include: {
      variant: {
        select: {
          color: true,
          product: { select: { id: true, code: true, name: true } },
          size: { select: { id: true, label: true } },
        },
      },
    },
  },
  payments: { orderBy: { id: 'asc' } },
  exchanges: { select: { id: true, createdAt: true }, orderBy: { id: 'asc' } },
  storeCreditUse: {
    select: {
      amount: true,
      storeCredit: { select: { id: true, holderName: true } },
    },
  },
} satisfies Prisma.SaleInclude;

export type SaleRecord = Prisma.SaleGetPayload<{
  include: typeof SALE_INCLUDE;
}>;

/** Lo que se lee para una fila del listado (§3.3). */
export const SALE_SUMMARY_INCLUDE = {
  seller: { select: { id: true, name: true } },
  items: { select: { quantity: true } },
  payments: { select: { method: true }, orderBy: { id: 'asc' } },
  storeCreditUse: { select: { id: true } },
} satisfies Prisma.SaleInclude;

export type SaleSummaryRecord = Prisma.SaleGetPayload<{
  include: typeof SALE_SUMMARY_INCLUDE;
}>;

interface Person {
  id: number;
  name: string;
}

export interface SaleItemView {
  id: number;
  variantId: number;
  product: { id: number; code: string; name: string };
  size: { id: number; label: string };
  color: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface SalePaymentView {
  id: number;
  method: PaymentMethod;
  amount: number;
  installments: number | null;
  /** Con crédito: amount ÷ installments en pesos, solo para mostrar (§8 #14). */
  installmentAmount: number | null;
  reference: string | null;
}

/** Contrato S3 §2. Nunca lleva costo ni % de recargo (RF-19). */
export interface SaleView {
  id: number;
  channel: SaleChannel;
  status: SaleStatus;
  priceList: PriceList;
  total: number;
  notes: string | null;
  seller: Person;
  createdAt: string;
  items: SaleItemView[];
  payments: SalePaymentView[];
  voidedAt: string | null;
  voidedBy: Person | null;
  voidReason: string | null;
  /** Cambios hechos sobre esta venta (contrato S5 §3.7). */
  exchanges: { id: number; createdAt: string }[];
  /** Lo que cubrió un saldo a favor (contrato S5 §7). `used`: lo que se gastó de él. */
  storeCredit: {
    id: number;
    holderName: string;
    covered: number;
    used: number;
  } | null;
}

/** Contrato S3 §2, `SalePreview`: las líneas sin id y con el stock actual (`available`). */
export interface SalePreviewView {
  priceList: PriceList;
  items: (Omit<SaleItemView, 'id'> & { available: number })[];
  total: number;
  /** Lo que falta cobrar: el total, menos lo que cubre el saldo a favor. */
  amountDue: number;
  storeCredit: {
    id: number;
    holderName: string;
    expiresOn: string;
    available: number;
    covered: number;
    /** Lo que se gasta del saldo; puede ser más que `covered` (contrato S5 §7.2). */
    used: number;
    remaining: number;
  } | null;
  installmentAmount: number | null;
}

export interface SaleSummaryView {
  id: number;
  channel: SaleChannel;
  status: SaleStatus;
  total: number;
  seller: Person;
  createdAt: string;
  itemCount: number;
  methods: PaymentMethod[];
  /** Se pagó, entera o en parte, con saldo a favor. */
  usesStoreCredit: boolean;
}

const money = (value: Prisma.Decimal) => value.toNumber();

/** Un pago de una venta o de la diferencia de un cambio. */
export function toPaymentView(payment: {
  id: number;
  method: PaymentMethod;
  amount: Prisma.Decimal;
  installments: number | null;
  reference: string | null;
}): SalePaymentView {
  return {
    id: payment.id,
    method: payment.method,
    amount: money(payment.amount),
    installments: payment.installments,
    installmentAmount:
      payment.installments === null
        ? null
        : installmentAmount(payment.amount, payment.installments).toNumber(),
    reference: payment.reference,
  };
}

export function toSaleView(sale: SaleRecord): SaleView {
  return {
    id: sale.id,
    channel: sale.channel,
    status: sale.status,
    priceList: sale.priceList,
    total: money(sale.total),
    notes: sale.notes,
    seller: sale.seller,
    createdAt: sale.createdAt.toISOString(),
    items: sale.items.map((item) => ({
      id: item.id,
      variantId: item.variantId,
      product: item.variant.product,
      size: item.variant.size,
      color: item.variant.color,
      quantity: item.quantity,
      unitPrice: money(item.unitPrice),
      lineTotal: money(item.lineTotal),
    })),
    payments: sale.payments.map(toPaymentView),
    voidedAt: sale.voidedAt?.toISOString() ?? null,
    voidedBy: sale.voidedBy,
    voidReason: sale.voidReason,
    exchanges: sale.exchanges.map((e) => ({
      id: e.id,
      createdAt: e.createdAt.toISOString(),
    })),
    storeCredit: sale.storeCreditUse && {
      ...sale.storeCreditUse.storeCredit,
      covered: money(sale.total.sub(sum(sale.payments.map((p) => p.amount)))),
      used: money(sale.storeCreditUse.amount),
    },
  };
}

export function toSaleSummaryView(sale: SaleSummaryRecord): SaleSummaryView {
  return {
    id: sale.id,
    channel: sale.channel,
    status: sale.status,
    total: money(sale.total),
    seller: sale.seller,
    createdAt: sale.createdAt.toISOString(),
    itemCount: sale.items.reduce((acc, item) => acc + item.quantity, 0),
    methods: [...new Set(sale.payments.map((p) => p.method))],
    usesStoreCredit: sale.storeCreditUse !== null,
  };
}

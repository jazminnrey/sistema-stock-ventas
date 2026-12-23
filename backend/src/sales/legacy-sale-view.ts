import type { LegacySaleKind, PaymentMethod, Prisma } from '@prisma/client';

/** Una línea de las hojas DETALLE (HU-31). Es una prenda o un cobro, no una venta entera. */
export interface LegacySaleView {
  id: number;
  /** aaaa-mm-dd: la planilla no guarda la hora. */
  date: string;
  seller: string;
  kind: LegacySaleKind;
  code: string | null;
  description: string;
  quantity: number | null;
  amount: number;
  collected: number;
  note: string | null;
  /** `null` = la planilla no dice con qué se pagó. */
  payments: { method: PaymentMethod | null; amount: number }[];
}

export function toLegacySaleView(
  sale: Prisma.LegacySaleGetPayload<{ include: { payments: true } }>,
): LegacySaleView {
  return {
    id: sale.id,
    date: sale.date.toISOString().slice(0, 10),
    seller: sale.seller,
    kind: sale.kind,
    code: sale.code,
    description: sale.description,
    quantity: sale.quantity,
    amount: sale.amount.toNumber(),
    collected: sale.collected.toNumber(),
    note: sale.note,
    payments: sale.payments.map((p) => ({
      method: p.method,
      amount: p.amount.toNumber(),
    })),
  };
}

/** Filtro de una columna DATE, contando los dos días. */
export const legacyRange = (from: string, to: string) => ({
  gte: new Date(`${from}T00:00:00Z`),
  lte: new Date(`${to}T00:00:00Z`),
});

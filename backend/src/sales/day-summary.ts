import {
  LegacySaleKind,
  PaymentMethod,
  Prisma,
  SaleChannel,
  SaleStatus,
} from '@prisma/client';
import { PAYMENT_METHODS } from './dto/create-sale.dto.js';

/** Lo que hace falta de cada venta del día para el resumen. */
export interface SummarySale {
  status: SaleStatus;
  channel: SaleChannel;
  total: Prisma.Decimal;
  payments: { method: PaymentMethod; amount: Prisma.Decimal }[];
}

/** Los pagos de la diferencia de un cambio (contrato S5 §3.7). */
export interface SummaryExchange {
  payments: { method: PaymentMethod; amount: Prisma.Decimal }[];
}

/** Una línea anterior a la app, de la planilla (HU-31). `method: null` = la planilla no lo dice. */
export interface SummaryLegacySale {
  kind: LegacySaleKind;
  quantity: number | null;
  payments: { method: PaymentMethod | null; amount: Prisma.Decimal }[];
}

/** Un pago, hecho en la app, de una cuenta o seña que vino de la planilla (HU-31). */
export interface SummaryOldDebtPayment {
  method: PaymentMethod;
  amount: Prisma.Decimal;
}

/** Lo que la planilla suma al día o al mes. Ya está incluido en `total` y `byMethod`. */
export interface LegacyTotals {
  /** Prendas vendidas, fiadas o señadas: la planilla no dice cuántas ventas fueron. */
  garments: number;
  collected: number;
  /** Parte de `collected` sin medio de pago en la planilla: no está en `byMethod`. */
  unknownMethod: number;
}

/** Resumen del día (contrato S4 §2, `DaySummary`). Sin costo ni % de recargo (RF-19). */
export interface DaySummaryView {
  date: string;
  total: number;
  salesCount: number;
  byMethod: { method: PaymentMethod; amount: number; count: number }[];
  byChannel: { channel: SaleChannel; amount: number; count: number }[];
  voided: { count: number; amount: number };
  /** Cambios del día y la diferencia cobrada, que también suma en `total` y `byMethod`. */
  exchanges: { count: number; collected: number };
  /** Descontado del sueldo (contrato S7): suma en `total` y va aparte, no en `byMethod`. */
  payroll: { count: number; amount: number };
  /** Lo cubierto con saldo a favor (contrato S5 §7.3): ya se había cobrado, no suma en nada. */
  storeCredit: { count: number; amount: number };
  /** Ventas y cobros de la planilla (HU-31), ya sumados en `total`. */
  legacy: LegacyTotals;
  /** Pagos de cuentas y señas importadas (HU-31), ya sumados en `total`. */
  oldDebts: { count: number; collected: number };
}

const CHANNELS: SaleChannel[] = [SaleChannel.STORE, SaleChannel.CORDOBA];
const ZERO = new Prisma.Decimal(0);

/**
 * Resumen de las ventas creadas un día (RF-39, §3.4, §8 #10). Las anuladas no suman en `total`, `byMethod`
 * ni `byChannel`: van aparte en `voided`. `byMethod` suma el monto de cada pago, así que un pago mixto
 * reparte la venta entre sus medios; su `count` es la cantidad de ventas que usaron ese medio. Las cuentas
 * van con Decimal y se pasan a número solo al final. La diferencia cobrada en los cambios suma en `total` y en
 * el monto de su medio; los `count` y `byChannel` son solo de ventas (contrato S5 §3.7).
 *
 * También suman lo cobrado según la planilla (`legacy`) y los pagos de cuentas importadas (`oldDebts`): esas
 * cuentas no generan una venta al saldarse, así que sin esto la plata no aparecería (HU-31).
 */
export function daySummary(
  date: string,
  sales: SummarySale[],
  exchanges: SummaryExchange[],
  legacy: SummaryLegacySale[] = [],
  oldDebts: SummaryOldDebtPayment[] = [],
): DaySummaryView {
  const differences = exchanges.flatMap((e) => e.payments);
  const collected = [
    ...differences,
    ...legacy.flatMap((s) => s.payments),
    ...oldDebts,
  ];
  const completed = sales.filter((s) => s.status === SaleStatus.COMPLETED);
  const voided = sales.filter((s) => s.status === SaleStatus.VOIDED);

  const withCredit = completed.filter((s) => s.total.greaterThan(paidOf(s)));

  const byMethod = PAYMENT_METHODS.map((method) => {
    let amount = ZERO;
    let count = 0;
    for (const sale of completed) {
      const payments = sale.payments.filter((p) => p.method === method);
      if (payments.length === 0) continue;
      count += 1;
      for (const p of payments) amount = amount.plus(p.amount);
    }
    for (const p of collected) {
      if (p.method === method) amount = amount.plus(p.amount);
    }
    return { method, amount: amount.toNumber(), count };
  });

  const byChannel = CHANNELS.map((channel) => {
    const ofChannel = completed.filter((s) => s.channel === channel);
    return {
      channel,
      amount: sumOf(ofChannel.map(paidOf)).toNumber(),
      count: ofChannel.length,
    };
  });

  return {
    date,
    // Suma de los pagos (§2): los de las ventas dan sus totales (RF-24), menos lo cubierto con saldo a favor.
    total: sumOf(
      [...completed.flatMap((s) => s.payments), ...collected].map(
        (p) => p.amount,
      ),
    ).toNumber(),
    salesCount: completed.length,
    byMethod,
    byChannel,
    voided: {
      count: voided.length,
      amount: sumOf(voided.map((s) => s.total)).toNumber(),
    },
    exchanges: {
      count: exchanges.length,
      collected: sumOf(differences.map((p) => p.amount)).toNumber(),
    },
    payroll: payrollOf([
      ...completed.map((s) => s.payments),
      ...oldDebts.map((p) => [p]),
    ]),
    storeCredit: {
      count: withCredit.length,
      amount: sumOf(withCredit.map((s) => s.total.sub(paidOf(s)))).toNumber(),
    },
    legacy: legacyTotals(legacy),
    oldDebts: {
      count: oldDebts.length,
      collected: sumOf(oldDebts.map((p) => p.amount)).toNumber(),
    },
  };
}

const GARMENT_KINDS: LegacySaleKind[] = [
  LegacySaleKind.SALE,
  LegacySaleKind.ACCOUNT,
  LegacySaleKind.DEPOSIT,
];

export function legacyTotals(sales: SummaryLegacySale[]): LegacyTotals {
  const payments = sales.flatMap((s) => s.payments);
  return {
    garments: sales
      .filter((s) => GARMENT_KINDS.includes(s.kind))
      .reduce((acc, s) => acc + (s.quantity ?? 1), 0),
    collected: sumOf(payments.map((p) => p.amount)).toNumber(),
    unknownMethod: sumOf(
      payments.filter((p) => p.method === null).map((p) => p.amount),
    ).toNumber(),
  };
}

/** Ventas con algún pago descontado del sueldo y el monto descontado. */
export function payrollOf(
  sales: { method: PaymentMethod; amount: Prisma.Decimal }[][],
): { count: number; amount: number } {
  let count = 0;
  let amount = ZERO;
  for (const payments of sales) {
    const own = payments.filter((p) => p.method === PaymentMethod.PAYROLL);
    if (own.length) count += 1;
    for (const p of own) amount = amount.plus(p.amount);
  }
  return { count, amount: amount.toNumber() };
}

/** Lo cobrado en una venta. */
const paidOf = (sale: SummarySale) => sumOf(sale.payments.map((p) => p.amount));

function sumOf(values: Prisma.Decimal[]): Prisma.Decimal {
  return values.reduce((acc, v) => acc.plus(v), ZERO);
}

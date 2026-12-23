import { PaymentMethod, Prisma, SaleChannel } from '@prisma/client';
import { argentinaWallClock } from '../common/date-range.js';
import {
  legacyTotals,
  type LegacyTotals,
  type SummaryLegacySale,
  type SummaryOldDebtPayment,
} from './day-summary.js';
import { PAYMENT_METHODS } from './dto/create-sale.dto.js';

/** Lo que hace falta de cada venta completada para las cuentas del mes. */
export interface MonthSale {
  createdAt: Date;
  channel: SaleChannel;
  total: Prisma.Decimal;
  payments: { method: PaymentMethod; amount: Prisma.Decimal }[];
}

/** Un cambio y los pagos de su diferencia (contrato S5 §3.7). */
export interface MonthExchange {
  createdAt: Date;
  payments: { method: PaymentMethod; amount: Prisma.Decimal }[];
}

/** Lo mismo que en el resumen del día, con su fecha (HU-31). */
export type MonthLegacySale = SummaryLegacySale & { createdAt: Date };
export type MonthOldDebtPayment = SummaryOldDebtPayment & { createdAt: Date };

/** Un mes (contrato S4 §2, `MonthSummary`). Sin costo ni % de recargo (RF-19). */
export interface MonthSummaryView {
  month: string;
  total: number;
  salesCount: number;
  averageTicket: number | null;
  changePct: number | null;
  byMethod: { method: PaymentMethod; amount: number }[];
  cordoba: { count: number; amount: number };
  /** Cambios del mes y la diferencia cobrada, que también suma en `total` y `byMethod`. */
  exchanges: { count: number; collected: number };
  /** Descontado del sueldo (contrato S7): suma en `total` y va aparte, no en `byMethod`. */
  payroll: { amount: number };
  /** Ventas y cobros de la planilla (HU-31), ya sumados en `total`. */
  legacy: LegacyTotals;
  /** Pagos de cuentas y señas importadas (HU-31), ya sumados en `total`. */
  oldDebts: { count: number; collected: number };
}

export interface MonthlySalesView {
  year: number;
  months: MonthSummaryView[];
}

const ZERO = new Prisma.Decimal(0);

/** Mes aaaa-mm de una venta, en hora de Argentina. */
export function monthInArgentina(date: Date): string {
  return argentinaWallClock(date).toISOString().slice(0, 7);
}

interface Totals {
  total: Prisma.Decimal;
  count: number;
  byMethod: Map<PaymentMethod, Prisma.Decimal>;
  cordobaCount: number;
  cordobaAmount: Prisma.Decimal;
  exchangeCount: number;
  collected: Prisma.Decimal;
  /** Total solo de las ventas de la app, para el ticket promedio. */
  sold: Prisma.Decimal;
  legacy: MonthLegacySale[];
  oldDebtCount: number;
  oldDebtCollected: Prisma.Decimal;
}

const emptyTotals = (): Totals => ({
  total: ZERO,
  count: 0,
  byMethod: new Map(),
  cordobaCount: 0,
  cordobaAmount: ZERO,
  exchangeCount: 0,
  collected: ZERO,
  sold: ZERO,
  legacy: [],
  oldDebtCount: 0,
  oldDebtCollected: ZERO,
});

/**
 * Ventas por mes (RF-40, §3.5, §8 #11 y #12). Recibe solo ventas completadas (las anuladas no cuentan) de
 * diciembre del año anterior a diciembre del año pedido, y arma los 12 meses del año, también los que están
 * en 0. `currentMonth` (aaaa-mm, hoy en Argentina) sirve para no comparar los meses que todavía no empezaron.
 *
 * - `total` suma los pagos (es igual a la suma de los totales, RF-24) e incluye Córdoba, que además va aparte, y la
 *   diferencia cobrada en los cambios (contrato S5 §3.7).
 * - `byMethod`: los 5 medios por separado, siempre, en el orden de siempre (decisión de jazmin, HU-14).
 * - `averageTicket`: al peso más cercano, ,5 hacia arriba; `null` sin ventas. Solo de ventas de la app, sin los
 *   cambios ni la planilla (que no dice cuántas ventas fueron).
 * - `changePct`: al entero más cercano, ,5 lejos del cero; `null` si el mes anterior está en 0 o si el mes
 *   todavía no empezó (decisiones de jazmin, HU-14).
 */
export function monthlySales(
  year: number,
  sales: MonthSale[],
  exchanges: MonthExchange[],
  currentMonth: string,
  legacy: MonthLegacySale[] = [],
  oldDebts: MonthOldDebtPayment[] = [],
): MonthlySalesView {
  const byMonth = new Map<string, Totals>();
  const add = ({
    createdAt,
    payments,
  }: Pick<MonthLegacySale, 'createdAt' | 'payments'>): Totals => {
    const key = monthInArgentina(createdAt);
    const t = byMonth.get(key) ?? emptyTotals();
    byMonth.set(key, t);
    for (const p of payments) {
      t.total = t.total.plus(p.amount);
      if (p.method === null) continue;
      t.byMethod.set(
        p.method,
        (t.byMethod.get(p.method) ?? ZERO).plus(p.amount),
      );
    }
    return t;
  };
  for (const exchange of exchanges) {
    const t = add(exchange);
    t.exchangeCount += 1;
    for (const p of exchange.payments) t.collected = t.collected.plus(p.amount);
  }
  for (const sale of sales) {
    const t = add(sale);
    t.count += 1;
    for (const p of sale.payments) t.sold = t.sold.plus(p.amount);
    if (sale.channel === SaleChannel.CORDOBA) {
      t.cordobaCount += 1;
      t.cordobaAmount = t.cordobaAmount.plus(sale.total);
    }
  }

  for (const line of legacy) add(line).legacy.push(line);
  for (const { createdAt, ...payment } of oldDebts) {
    const t = add({ createdAt, payments: [payment] });
    t.oldDebtCount += 1;
    t.oldDebtCollected = t.oldDebtCollected.plus(payment.amount);
  }

  const keys = [
    `${year - 1}-12`,
    ...Array.from(
      { length: 12 },
      (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`,
    ),
  ];

  const months = keys.slice(1).map((month, i) => {
    const t = byMonth.get(month) ?? emptyTotals();
    const prev = byMonth.get(keys[i])?.total ?? ZERO;
    return {
      month,
      total: t.total.toNumber(),
      salesCount: t.count,
      averageTicket:
        t.count === 0
          ? null
          : t.sold
              .div(t.count)
              .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP)
              .toNumber(),
      changePct:
        month > currentMonth || prev.isZero()
          ? null
          : t.total
              .div(prev)
              .minus(1)
              .times(100)
              .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP)
              .toNumber() + 0, // + 0: −0,4 redondea a −0 y tiene que salir 0
      byMethod: PAYMENT_METHODS.map((method) => ({
        method,
        amount: (t.byMethod.get(method) ?? ZERO).toNumber(),
      })),
      cordoba: { count: t.cordobaCount, amount: t.cordobaAmount.toNumber() },
      exchanges: {
        count: t.exchangeCount,
        collected: t.collected.toNumber(),
      },
      payroll: {
        amount: (t.byMethod.get(PaymentMethod.PAYROLL) ?? ZERO).toNumber(),
      },
      legacy: legacyTotals(t.legacy),
      oldDebts: {
        count: t.oldDebtCount,
        collected: t.oldDebtCollected.toNumber(),
      },
    };
  });

  return { year, months };
}

/** Un día con movimiento (HU-31). `total` es el mismo del resumen de ese día. */
export interface DayTotalView {
  date: string;
  total: number;
  salesCount: number;
  /** Prendas de la planilla. */
  legacyGarments: number;
}

/** Lo cobrado cada día, del más nuevo al más viejo. Los días sin movimiento no van. */
export function dailyTotals(
  sales: MonthSale[],
  exchanges: MonthExchange[],
  legacy: MonthLegacySale[],
  oldDebts: MonthOldDebtPayment[],
): DayTotalView[] {
  const days = new Map<
    string,
    { total: Prisma.Decimal; count: number; legacy: MonthLegacySale[] }
  >();
  const add = (createdAt: Date, payments: { amount: Prisma.Decimal }[]) => {
    const key = argentinaWallClock(createdAt).toISOString().slice(0, 10);
    const day = days.get(key) ?? { total: ZERO, count: 0, legacy: [] };
    days.set(key, day);
    for (const p of payments) day.total = day.total.plus(p.amount);
    return day;
  };
  for (const s of sales) add(s.createdAt, s.payments).count += 1;
  for (const e of exchanges) add(e.createdAt, e.payments);
  for (const l of legacy) add(l.createdAt, l.payments).legacy.push(l);
  for (const p of oldDebts) add(p.createdAt, [p]);
  return [...days]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, d]) => ({
      date,
      total: d.total.toNumber(),
      salesCount: d.count,
      legacyGarments: legacyTotals(d.legacy).garments,
    }));
}

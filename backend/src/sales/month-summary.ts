import { PaymentMethod, Prisma, SaleChannel } from '@prisma/client';
import { argentinaWallClock } from '../common/date-range.js';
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
}

const emptyTotals = (): Totals => ({
  total: ZERO,
  count: 0,
  byMethod: new Map(),
  cordobaCount: 0,
  cordobaAmount: ZERO,
  exchangeCount: 0,
  collected: ZERO,
});

/**
 * Ventas por mes (RF-40, §3.5, §8 #11 y #12). Recibe solo ventas completadas (las anuladas no cuentan) de
 * diciembre del año anterior a diciembre del año pedido, y arma los 12 meses del año, también los que están
 * en 0. `currentMonth` (aaaa-mm, hoy en Argentina) sirve para no comparar los meses que todavía no empezaron.
 *
 * - `total` suma los pagos (es igual a la suma de los totales, RF-24) e incluye Córdoba, que además va aparte, y la
 *   diferencia cobrada en los cambios (contrato S5 §3.7).
 * - `byMethod`: los 5 medios por separado, siempre, en el orden de siempre (decisión de jazmin, HU-14).
 * - `averageTicket`: al peso más cercano, ,5 hacia arriba; `null` sin ventas. Solo de ventas, sin los cambios.
 * - `changePct`: al entero más cercano, ,5 lejos del cero; `null` si el mes anterior está en 0 o si el mes
 *   todavía no empezó (decisiones de jazmin, HU-14).
 */
export function monthlySales(
  year: number,
  sales: MonthSale[],
  exchanges: MonthExchange[],
  currentMonth: string,
): MonthlySalesView {
  const byMonth = new Map<string, Totals>();
  const add = ({ createdAt, payments }: MonthExchange): Totals => {
    const key = monthInArgentina(createdAt);
    const t = byMonth.get(key) ?? emptyTotals();
    byMonth.set(key, t);
    for (const p of payments) {
      t.total = t.total.plus(p.amount);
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
    if (sale.channel === SaleChannel.CORDOBA) {
      t.cordobaCount += 1;
      t.cordobaAmount = t.cordobaAmount.plus(sale.total);
    }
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
          : t.total
              .minus(t.collected)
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
    };
  });

  return { year, months };
}

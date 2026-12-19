import { PaymentMethod, Prisma, SaleChannel, SaleStatus } from '@prisma/client';
import { PAYMENT_METHODS } from './dto/create-sale.dto.js';

/** Lo que hace falta de cada venta del día para el resumen. */
export interface SummarySale {
  status: SaleStatus;
  channel: SaleChannel;
  total: Prisma.Decimal;
  payments: { method: PaymentMethod; amount: Prisma.Decimal }[];
}

/** Resumen del día (contrato S4 §2, `DaySummary`). Sin costo ni % de recargo (RF-19). */
export interface DaySummaryView {
  date: string;
  total: number;
  salesCount: number;
  byMethod: { method: PaymentMethod; amount: number; count: number }[];
  byChannel: { channel: SaleChannel; amount: number; count: number }[];
  voided: { count: number; amount: number };
}

const CHANNELS: SaleChannel[] = [SaleChannel.STORE, SaleChannel.CORDOBA];
const ZERO = new Prisma.Decimal(0);

/**
 * Resumen de las ventas creadas un día (RF-39, §3.4, §8 #10). Las anuladas no suman en `total`, `byMethod`
 * ni `byChannel`: van aparte en `voided`. `byMethod` suma el monto de cada pago, así que un pago mixto
 * reparte la venta entre sus medios; su `count` es la cantidad de ventas que usaron ese medio. Las cuentas
 * van con Decimal y se pasan a número solo al final.
 */
export function daySummary(date: string, sales: SummarySale[]): DaySummaryView {
  const completed = sales.filter((s) => s.status === SaleStatus.COMPLETED);
  const voided = sales.filter((s) => s.status === SaleStatus.VOIDED);

  const byMethod = PAYMENT_METHODS.map((method) => {
    let amount = ZERO;
    let count = 0;
    for (const sale of completed) {
      const payments = sale.payments.filter((p) => p.method === method);
      if (payments.length === 0) continue;
      count += 1;
      for (const p of payments) amount = amount.plus(p.amount);
    }
    return { method, amount: amount.toNumber(), count };
  });

  const byChannel = CHANNELS.map((channel) => {
    const ofChannel = completed.filter((s) => s.channel === channel);
    return {
      channel,
      amount: sumOf(ofChannel.map((s) => s.total)).toNumber(),
      count: ofChannel.length,
    };
  });

  return {
    date,
    // Suma de los pagos (§2): es igual a la suma de los totales, porque al vender se exige (RF-24).
    total: sumOf(
      completed.flatMap((s) => s.payments.map((p) => p.amount)),
    ).toNumber(),
    salesCount: completed.length,
    byMethod,
    byChannel,
    voided: {
      count: voided.length,
      amount: sumOf(voided.map((s) => s.total)).toNumber(),
    },
  };
}

function sumOf(values: Prisma.Decimal[]): Prisma.Decimal {
  return values.reduce((acc, v) => acc.plus(v), ZERO);
}

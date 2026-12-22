import { PriceList, Prisma } from '@prisma/client';
import {
  priceItems,
  type ProductPrices,
  type QuantityPrice,
  sum,
} from '../sales/pricing.js';

const ZERO = new Prisma.Decimal(0);

/** Lo que devuelve: unidades de una prenda, a lo que se pagó cada una. */
export interface ReturnedUnits {
  productId: number;
  quantity: number;
  unitPrice: Prisma.Decimal;
}

interface DeliveredUnits {
  quantity: number;
  variant: ProductPrices & {
    productId: number;
    cashOnly: boolean;
    quantityPrices: QuantityPrice[];
  };
}

type Priced<T> = T & { unitPrice: Prisma.Decimal; lineTotal: Prisma.Decimal };

/**
 * Precio de lo que se lleva con una lista (contrato S5 §4.2). La misma prenda que devuelve va al precio que se
 * pagó, unidad por unidad; el resto, al precio de hoy. "Solo contado" va siempre a su precio efectivo (§4.3).
 */
export function priceDeliveries<T extends DeliveredUnits>(
  returned: ReturnedUnits[],
  deliveries: T[],
  priceList: PriceList,
): Priced<T>[] {
  const pool = returned.map((r) => ({ ...r }));
  const split = deliveries.map((line) => {
    let paid = ZERO;
    let rest = line.quantity;
    for (const units of pool) {
      if (units.productId !== line.variant.productId) continue;
      const taken = Math.min(rest, units.quantity);
      units.quantity -= taken;
      rest -= taken;
      paid = paid.add(units.unitPrice.mul(taken));
    }
    return { paid, rest };
  });

  const today = new Map<number, Prisma.Decimal>();
  const priceToday = (list: PriceList, cashOnly: boolean) => {
    const lines = deliveries.flatMap(({ variant }, index) =>
      variant.cashOnly === cashOnly && split[index].rest > 0
        ? [{ index, quantity: split[index].rest, variant }]
        : [],
    );
    for (const line of priceItems(lines, list)) {
      today.set(line.index, line.lineTotal);
    }
  };
  priceToday(PriceList.CASH, true);
  priceToday(priceList, false);

  return deliveries.map((line, i) => {
    const lineTotal = split[i].paid.add(today.get(i) ?? ZERO);
    const unitPrice = lineTotal
      .div(line.quantity)
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    return { ...line, unitPrice, lineTotal };
  });
}

export interface Quote<T> {
  priceList: PriceList | null;
  deliveries: Priced<T>[];
  returnedTotal: Prisma.Decimal;
  deliveredTotal: Prisma.Decimal;
  amountDue: Prisma.Decimal;
  creditToIssue: Prisma.Decimal;
}

/**
 * La cuenta del cambio (contrato S5 §4.3). Primero con la lista de la venta original: si no queda nada para
 * cobrar, la resta es el saldo. Si hay diferencia, vale la lista de cómo se paga; si con esa la diferencia
 * desaparece, no se cobra nada y tampoco queda saldo.
 */
export function quoteExchange<T extends DeliveredUnits>(
  returned: ReturnedUnits[],
  deliveries: T[],
  originalList: PriceList,
  paymentList: PriceList | null,
): Quote<T> {
  const returnedTotal = sum(returned.map((r) => r.unitPrice.mul(r.quantity)));
  const withList = (list: PriceList) => {
    const lines = priceDeliveries(returned, deliveries, list);
    return { lines, total: sum(lines.map((l) => l.lineTotal)) };
  };

  const original = withList(originalList);
  if (original.total.lessThanOrEqualTo(returnedTotal)) {
    return {
      priceList: deliveries.length === 0 ? null : originalList,
      deliveries: original.lines,
      returnedTotal,
      deliveredTotal: original.total,
      amountDue: ZERO,
      creditToIssue: returnedTotal.sub(original.total),
    };
  }
  const list = paymentList ?? originalList;
  const paid = withList(list);
  return {
    priceList: list,
    deliveries: paid.lines,
    returnedTotal,
    deliveredTotal: paid.total,
    amountDue: Prisma.Decimal.max(ZERO, paid.total.sub(returnedTotal)),
    creditToIssue: ZERO,
  };
}

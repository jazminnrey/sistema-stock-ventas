import { HttpStatus } from '@nestjs/common';
import { PaymentMethod, PriceKind, Prisma, PriceList } from '@prisma/client';
import { ApiException } from '../common/api-exception.js';

/** Los precios de la prenda que se usan para cobrar (contrato S3 §3.2). */
export interface ProductPrices {
  cashPrice: Prisma.Decimal;
  /** `null` en las prendas "solo contado" (contrato S4 §3.10.3): nunca llegan a `CARD`. */
  cardPrice: Prisma.Decimal | null;
  promoPrice: Prisma.Decimal | null;
}

/**
 * Precio unitario que se cobra según la lista (RF-18; contrato S3 §3.2 y §8 #3): con `CASH`, la promo si
 * la prenda tiene, si no el efectivo; con `CARD`, el precio tarjeta aunque tenga promo. Sin redondeos
 * (§8 #5). `PROMO` no se usa (§8 #4).
 */
export function unitPriceFor(
  product: ProductPrices,
  priceList: PriceList,
): Prisma.Decimal {
  switch (priceList) {
    case PriceList.CASH:
      return product.promoPrice ?? product.cashPrice;
    case PriceList.CARD:
      // cashOnlyError lo frena antes; si llega acá, es un error del sistema, no del pedido.
      if (product.cardPrice === null) {
        throw new Error('Prenda solo contado con precio tarjeta');
      }
      return product.cardPrice;
    default:
      throw new Error(`Lista de precios sin uso: ${priceList}`);
  }
}

/** Suma de montos, en Decimal (nunca en number). */
export function sum(values: Prisma.Decimal[]): Prisma.Decimal {
  return values.reduce((acc, v) => acc.add(v), new Prisma.Decimal(0));
}

/**
 * Lista de precios de la venta según sus medios de pago (RF-18; contrato S3 §3.2 y §8 #7): si hay un pago
 * con crédito, toda la venta va a precio tarjeta; si no, a precio efectivo.
 */
export function priceListFor(payments: { method: PaymentMethod }[]): PriceList {
  return payments.some((p) => p.method === PaymentMethod.CREDIT)
    ? PriceList.CARD
    : PriceList.CASH;
}

/**
 * Valor de cada cuota, solo para mostrar (contrato S3 §8 #14): monto ÷ cuotas, redondeado a pesos (desde 50
 * centavos, hacia arriba). No se guarda: lo que cobra cada cuota lo define el posnet.
 */
export function installmentAmount(
  amount: Prisma.Decimal,
  installments: number,
): Prisma.Decimal {
  return amount
    .div(installments)
    .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
}

/** Medios que acepta una venta con alguna prenda "solo contado" (contrato S4 §3.11.1, CA-29.4). */
const CASH_ONLY_METHODS: PaymentMethod[] = [
  PaymentMethod.CASH,
  PaymentMethod.QR,
  PaymentMethod.DEBIT,
  PaymentMethod.TRANSFER,
];

/** Si ningún pago es con crédito: efectivo, QR, débito y transferencia, solos o combinados. */
export function acceptsCashOnly(
  payments: { method: PaymentMethod }[],
): boolean {
  return payments.every((p) => CASH_ONLY_METHODS.includes(p.method));
}

/**
 * 400 CASH_ONLY_ITEM con la primera prenda "solo contado", en el orden de las líneas, o `null` si no hay
 * ninguna. Se usa cuando los medios (o la lista del preview) no la aceptan.
 */
export function cashOnlyError(
  lines: { cashOnly: boolean; productName: string }[],
): ApiException | null {
  const line = lines.find((l) => l.cashOnly);
  if (!line) return null;
  return new ApiException(
    HttpStatus.BAD_REQUEST,
    'CASH_ONLY_ITEM',
    `${line.productName} es solo contado: no va con crédito, seña, a cuenta ni a prueba`,
  );
}

/** "Llevando `quantity` unidades de la prenda, `totalPrice` en total" (contrato S4 §3.11.2). */
export interface QuantityPrice {
  quantity: number;
  totalPrice: Prisma.Decimal;
}

/**
 * Total de `quantity` unidades de una prenda (§3.11.2): si esa cantidad exacta está cargada, su precio; si
 * no, la combinación más barata entre las cargadas (se pueden repetir) y unidades sueltas.
 */
export function quantityTotal(
  quantity: number,
  unitPrice: Prisma.Decimal,
  quantityPrices: QuantityPrice[],
): Prisma.Decimal {
  const exact = quantityPrices.find((q) => q.quantity === quantity);
  if (exact) return exact.totalPrice;
  // best[n] = lo más barato para n unidades.
  const best = [new Prisma.Decimal(0)];
  for (let n = 1; n <= quantity; n++) {
    best[n] = best[n - 1].add(unitPrice);
    for (const q of quantityPrices) {
      if (q.quantity > n) continue;
      const total = best[n - q.quantity].add(q.totalPrice);
      if (total.lessThan(best[n])) best[n] = total;
    }
  }
  return best[quantity];
}

/**
 * Reparte el total de una prenda entre sus líneas según la cantidad de cada una, redondeando hacia abajo a
 * pesos; la última lleva lo que falta, así la suma da exacto (§3.11.2).
 */
export function splitTotal(
  total: Prisma.Decimal,
  quantities: number[],
): Prisma.Decimal[] {
  const units = quantities.reduce((acc, q) => acc + q, 0);
  const parts = quantities
    .slice(0, -1)
    .map((q) =>
      total.mul(q).div(units).toDecimalPlaces(0, Prisma.Decimal.ROUND_DOWN),
    );
  return [...parts, total.sub(sum(parts))];
}

/** Una línea a cobrar: la cantidad y los precios de su prenda. */
interface PriceableLine {
  quantity: number;
  variant: ProductPrices & {
    productId: number;
    quantityPrices: QuantityPrice[];
  };
}

/**
 * Precio de cada línea, en el mismo orden. Los precios por cantidad son solo de la lista `CASH` y suman las
 * unidades de la prenda en toda la venta, sin importar talle ni color (§3.11.2). Con ellos, `unitPrice` es
 * `lineTotal` ÷ cantidad, con 2 decimales; sin ellos, `lineTotal` es `unitPrice` × cantidad.
 */
export function priceItems<T extends PriceableLine>(
  lines: T[],
  priceList: PriceList,
): (T & { unitPrice: Prisma.Decimal; lineTotal: Prisma.Decimal })[] {
  const byProduct = new Map<number, T[]>();
  if (priceList === PriceList.CASH) {
    for (const line of lines) {
      const { productId, quantityPrices } = line.variant;
      if (quantityPrices.length === 0) continue;
      byProduct.set(productId, [...(byProduct.get(productId) ?? []), line]);
    }
  }
  const lineTotals = new Map<T, Prisma.Decimal>();
  for (const group of byProduct.values()) {
    const { variant } = group[0];
    const quantities = group.map((l) => l.quantity);
    const total = quantityTotal(
      quantities.reduce((acc, q) => acc + q, 0),
      unitPriceFor(variant, priceList),
      variant.quantityPrices,
    );
    const parts = splitTotal(total, quantities);
    group.forEach((line, i) => lineTotals.set(line, parts[i]));
  }
  return lines.map((line) => {
    const lineTotal = lineTotals.get(line);
    if (lineTotal === undefined) {
      const unitPrice = unitPriceFor(line.variant, priceList);
      return { ...line, unitPrice, lineTotal: unitPrice.mul(line.quantity) };
    }
    const unitPrice = lineTotal
      .div(line.quantity)
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    return { ...line, unitPrice, lineTotal };
  });
}

/**
 * Cómo se cobró cada línea ya calculada, para saber después si tiene cambio (contrato S5 §3.7). Si un precio
 * por cantidad bajó el total de la prenda, todas sus líneas son `QUANTITY`.
 */
export function priceKinds(
  lines: {
    quantity: number;
    lineTotal: Prisma.Decimal;
    variant: ProductPrices & { productId: number; cashOnly: boolean };
  }[],
  priceList: PriceList,
): PriceKind[] {
  return lines.map(({ variant }) => {
    if (variant.cashOnly) return PriceKind.CASH_ONLY;
    if (priceList !== PriceList.CASH) return PriceKind.REGULAR;
    const group = lines.filter(
      (l) => l.variant.productId === variant.productId,
    );
    const loose = unitPriceFor(variant, priceList).mul(
      group.reduce((acc, l) => acc + l.quantity, 0),
    );
    if (sum(group.map((l) => l.lineTotal)).lessThan(loose)) {
      return PriceKind.QUANTITY;
    }
    return variant.promoPrice === null ? PriceKind.REGULAR : PriceKind.PROMO;
  });
}

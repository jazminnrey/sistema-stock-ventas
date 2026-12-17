import { PaymentMethod, Prisma, PriceList } from '@prisma/client';

/** Los precios de la prenda que se usan para cobrar (contrato S3 §3.2). */
export interface ProductPrices {
  cashPrice: Prisma.Decimal;
  cardPrice: Prisma.Decimal;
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

import { HttpStatus } from '@nestjs/common';
import { PaymentMethod, Prisma, PriceList } from '@prisma/client';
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
      // cashOnlyWithCard lo frena antes; si llega acá, es un error del sistema, no del pedido.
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

/**
 * Contrato S4 §3.10.3 (CA-29.4): una venta o un preview a precio tarjeta (es decir, con crédito) no puede
 * llevar prendas "solo contado". Devuelve el 400 CASH_ONLY_ITEM con la primera, en el orden de las líneas,
 * o `null` si se puede seguir. Débito, transferencia, QR y efectivo se aceptan (§8 #31, P5 abierta).
 */
export function cashOnlyWithCard(
  lines: { cashOnly: boolean; productName: string }[],
  priceList: PriceList,
): ApiException | null {
  if (priceList !== PriceList.CARD) return null;
  const line = lines.find((l) => l.cashOnly);
  if (!line) return null;
  return new ApiException(
    HttpStatus.BAD_REQUEST,
    'CASH_ONLY_ITEM',
    `${line.productName} es solo contado: no se puede cobrar con crédito`,
  );
}

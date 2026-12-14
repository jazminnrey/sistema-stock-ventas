import { Prisma } from '@prisma/client';

/**
 * Precio tarjeta cuando la jefa no lo escribe (contrato S2 §8 #8 y #9):
 * efectivo × (1 + % / 100), redondeado al múltiplo de $10 más cercano (,5 hacia arriba, como
 * `Math.round(v / 10) * 10` del prototipo). Siempre sobre el precio efectivo, nunca sobre la promo.
 */
export function cardPriceFrom(
  cashPrice: Prisma.Decimal,
  cardSurchargePct: Prisma.Decimal,
): Prisma.Decimal {
  return cashPrice
    .mul(cardSurchargePct.div(100).add(1))
    .div(10)
    .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP)
    .mul(10);
}

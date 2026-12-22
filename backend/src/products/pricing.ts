import { Prisma } from '@prisma/client';
import { validationError } from '../common/api-exception.js';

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

/** Contrato S4 §3.10.2 (HU-29). */
export const CASH_ONLY_CARD_PRICE_MESSAGE =
  'Una prenda solo contado no lleva precio tarjeta ni recargo';

/** Lo que la prenda tiene hoy (en una edición) o nada (en un alta). */
export interface CurrentCardPricing {
  cashOnly: boolean;
  cashPrice: Prisma.Decimal;
  cardPrice: Prisma.Decimal | null;
  cardSurchargePct: Prisma.Decimal | null;
}

export interface CardPricing {
  cardPrice: Prisma.Decimal | null;
  cardSurchargePct: Prisma.Decimal | null;
}

/**
 * Precio tarjeta y % que quedan en la prenda (contrato S2 §3.3.3 y §3.3.4, S4 §3.10.2):
 *
 * - "Solo contado": los dos en `null`. Si el pedido trae alguno de los dos, 400 (§8 #27).
 * - Común: el % que venga; si no, el que tenía (si ya era común) o el del local. El precio tarjeta que
 *   venga; si no, el que tenía cuando no cambian ni el efectivo ni el %; si no, se calcula (§8 #8 y #28).
 */
export function resolveCardPricing(input: {
  cashOnly: boolean;
  cashPrice: Prisma.Decimal;
  cardPrice?: Prisma.Decimal;
  cardSurchargePct?: Prisma.Decimal;
  defaultCardSurchargePct: Prisma.Decimal;
  current?: CurrentCardPricing;
}): CardPricing {
  if (input.cashOnly) {
    if (input.cardPrice !== undefined || input.cardSurchargePct !== undefined) {
      throw validationError([CASH_ONLY_CARD_PRICE_MESSAGE]);
    }
    return { cardPrice: null, cardSurchargePct: null };
  }

  const wasCommon =
    input.current !== undefined &&
    !input.current.cashOnly &&
    input.current.cardPrice !== null &&
    input.current.cardSurchargePct !== null;
  const cardSurchargePct =
    input.cardSurchargePct ??
    (wasCommon
      ? input.current!.cardSurchargePct!
      : input.defaultCardSurchargePct);
  if (input.cardPrice !== undefined) {
    return { cardPrice: input.cardPrice, cardSurchargePct };
  }
  const unchanged =
    wasCommon &&
    input.cashPrice.equals(input.current!.cashPrice) &&
    cardSurchargePct.equals(input.current!.cardSurchargePct!);
  return {
    cardPrice: unchanged
      ? input.current!.cardPrice
      : cardPriceFrom(input.cashPrice, cardSurchargePct),
    cardSurchargePct,
  };
}

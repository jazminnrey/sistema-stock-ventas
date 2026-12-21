import { Prisma } from '@prisma/client';
import {
  CASH_ONLY_CARD_PRICE_MESSAGE,
  cardPriceFrom,
  resolveCardPricing,
} from './pricing.js';

const d = (v: number | string) => new Prisma.Decimal(v);

describe('cardPriceFrom (contrato S2 §8 #8)', () => {
  it.each([
    // efectivo, %, tarjeta esperada
    [12000, 35, '16200'], // exacto
    [10000, 28, '12800'], // el % de la última carga
    [12345, 35, '16670'], // 16665,75 -> 16670
    [12341, 35, '16660'], // 16660,35 -> 16660
    [10, 25, '10'], // 12,5 -> 10
    [10, 50, '20'], // 15 -> 20: el ,5 redondea hacia arriba
    [9999.99, 35, '13500'], // 13499,9865 -> 13500
    [5000, 0, '5000'], // sin recargo
    [5000, 200, '15000'], // recargo máximo
  ])('efectivo %p con %p%% da %s', (cash, pct, expected) => {
    expect(cardPriceFrom(d(cash), d(pct)).toFixed(2)).toBe(
      d(expected).toFixed(2),
    );
  });

  it('con un % con decimales no pierde precisión', () => {
    expect(cardPriceFrom(d('15000'), d('27.5')).toFixed(2)).toBe('19130.00'); // 19125 -> 19130
  });
});

describe('resolveCardPricing (contrato S4 §3.10.2, HU-29)', () => {
  const base = { defaultCardSurchargePct: d(35) };
  const common = {
    cashOnly: false,
    cashPrice: d(10000),
    cardPrice: d(12800),
    cardSurchargePct: d(28),
  };
  const cashOnly = {
    cashOnly: true,
    cashPrice: d(3500),
    cardPrice: null,
    cardSurchargePct: null,
  };
  const text = (p: { cardPrice: unknown; cardSurchargePct: unknown }) => ({
    cardPrice: p.cardPrice === null ? null : String(p.cardPrice),
    cardSurchargePct:
      p.cardSurchargePct === null ? null : String(p.cardSurchargePct),
  });

  it('alta solo contado: sin precio tarjeta ni %', () => {
    expect(
      resolveCardPricing({ ...base, cashOnly: true, cashPrice: d(3500) }),
    ).toEqual({ cardPrice: null, cardSurchargePct: null });
  });

  it.each([
    ['precio tarjeta', { cardPrice: d(5000) }],
    ['%', { cardSurchargePct: d(35) }],
  ])('solo contado con %s: 400 VALIDATION_ERROR', (_name, extra) => {
    try {
      resolveCardPricing({
        ...base,
        cashOnly: true,
        cashPrice: d(3500),
        ...extra,
      });
      throw new Error('no falló');
    } catch (error) {
      expect((error as { getResponse(): unknown }).getResponse()).toEqual({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: [CASH_ONLY_CARD_PRICE_MESSAGE],
      });
    }
  });

  it('alta común sin %: usa el del local y calcula', () => {
    expect(
      text(
        resolveCardPricing({ ...base, cashOnly: false, cashPrice: d(12000) }),
      ),
    ).toEqual({ cardPrice: '16200', cardSurchargePct: '35' });
  });

  it('alta común con precio tarjeta escrito: lo respeta', () => {
    expect(
      text(
        resolveCardPricing({
          ...base,
          cashOnly: false,
          cashPrice: d(12000),
          cardPrice: d(15000),
        }),
      ),
    ).toEqual({ cardPrice: '15000', cardSurchargePct: '35' });
  });

  it('edición común sin cambios de precio: deja el precio tarjeta que tenía', () => {
    expect(
      text(
        resolveCardPricing({
          ...base,
          cashOnly: false,
          cashPrice: d(10000),
          current: { ...common, cardPrice: d(12999) },
        }),
      ),
    ).toEqual({ cardPrice: '12999', cardSurchargePct: '28' });
  });

  it('edición común con efectivo nuevo: recalcula con el % que tenía', () => {
    expect(
      text(
        resolveCardPricing({
          ...base,
          cashOnly: false,
          cashPrice: d(20000),
          current: common,
        }),
      ),
    ).toEqual({ cardPrice: '25600', cardSurchargePct: '28' });
  });

  it('pasar a solo contado: los dos en null', () => {
    expect(
      resolveCardPricing({
        ...base,
        cashOnly: true,
        cashPrice: d(10000),
        current: common,
      }),
    ).toEqual({ cardPrice: null, cardSurchargePct: null });
  });

  it('volver a común sin %: calcula con el % del local (§8 #28)', () => {
    expect(
      text(
        resolveCardPricing({
          ...base,
          cashOnly: false,
          cashPrice: d(3500),
          current: cashOnly,
        }),
      ),
    ).toEqual({ cardPrice: '4730', cardSurchargePct: '35' }); // 4725 -> 4730
  });

  it('volver a común con %: calcula con ese %', () => {
    expect(
      text(
        resolveCardPricing({
          ...base,
          cashOnly: false,
          cashPrice: d(3500),
          cardSurchargePct: d(28),
          current: cashOnly,
        }),
      ),
    ).toEqual({ cardPrice: '4480', cardSurchargePct: '28' });
  });
});

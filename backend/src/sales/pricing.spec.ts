import { Prisma, PriceList } from '@prisma/client';
import { sum, unitPriceFor } from './pricing.js';

const d = (v: string | number) => new Prisma.Decimal(v);
const remera = { cashPrice: d(10000), cardPrice: d(13500), promoPrice: null };
const enPromo = {
  cashPrice: d(10000),
  cardPrice: d(13500),
  promoPrice: d(8000),
};

describe('unitPriceFor', () => {
  it('CASH sin promo: precio efectivo', () => {
    expect(unitPriceFor(remera, PriceList.CASH).toString()).toBe('10000');
  });

  it('CASH con promo: la promo', () => {
    expect(unitPriceFor(enPromo, PriceList.CASH).toString()).toBe('8000');
  });

  it('CARD: precio tarjeta, aunque tenga promo', () => {
    expect(unitPriceFor(remera, PriceList.CARD).toString()).toBe('13500');
    expect(unitPriceFor(enPromo, PriceList.CARD).toString()).toBe('13500');
  });

  it('PROMO no se usa', () => {
    expect(() => unitPriceFor(remera, PriceList.PROMO)).toThrow();
  });
});

describe('sum', () => {
  it('suma en Decimal, sin errores de coma flotante', () => {
    expect(sum([d('0.1'), d('0.2')]).equals(d('0.3'))).toBe(true);
    expect(sum([d('12000.50'), d(3).mul(d('999.99'))]).toString()).toBe(
      '15000.47',
    );
  });

  it('sin valores da 0', () => {
    expect(sum([]).toString()).toBe('0');
  });
});

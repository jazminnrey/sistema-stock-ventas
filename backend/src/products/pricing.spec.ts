import { Prisma } from '@prisma/client';
import { cardPriceFrom } from './pricing.js';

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

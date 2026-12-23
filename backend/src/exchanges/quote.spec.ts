import { PriceList, Prisma } from '@prisma/client';
import { quoteExchange } from './quote.js';

const D = (n: number) => new Prisma.Decimal(n);
const { CASH, CARD } = PriceList;

/** Prenda que se lleva. `cash` y `card` son los precios de hoy. */
const line = (
  productId: number,
  cash: number,
  card: number,
  quantity = 1,
  extra: {
    promo?: number;
    cashOnly?: boolean;
    prices?: [number, number][];
  } = {},
) => ({
  quantity,
  variant: {
    productId,
    cashPrice: D(cash),
    cardPrice: extra.cashOnly ? null : D(card),
    promoPrice: extra.promo === undefined ? null : D(extra.promo),
    cashOnly: extra.cashOnly ?? false,
    quantityPrices: (extra.prices ?? []).map(([q, total]) => ({
      quantity: q,
      totalPrice: D(total),
    })),
  },
});

const back = (productId: number, unitPrice: number, quantity = 1) => ({
  productId,
  quantity,
  unitPrice: D(unitPrice),
});

function quote(
  returned: ReturnType<typeof back>[],
  deliveries: ReturnType<typeof line>[],
  original: PriceList,
  payment: PriceList | null,
) {
  const q = quoteExchange(returned, deliveries, original, payment);
  return {
    list: q.priceList,
    due: q.amountDue.toNumber(),
    credit: q.creditToIssue.toNumber(),
    lines: q.deliveries.map((l) => l.lineTotal.toNumber()),
  };
}

describe('quoteExchange: los casos de contrato S5 §4.3', () => {
  it.each([
    [
      'otro talle, pagado con crédito',
      27000,
      [1, 20000, 27000],
      CARD,
      CASH,
      0,
      0,
    ],
    [
      'otro talle, la prenda aumentó',
      20000,
      [1, 25000, 33750],
      CASH,
      CASH,
      0,
      0,
    ],
    ['otro talle, la prenda bajó', 20000, [1, 15000, 20250], CASH, CASH, 0, 0],
    ['más cara, en efectivo', 20000, [2, 30000, 40500], CASH, CASH, 10000, 0],
    ['más cara, con crédito', 20000, [2, 30000, 40500], CASH, CARD, 20500, 0],
    [
      'más barata, pagada en efectivo',
      20000,
      [2, 12000, 16200],
      CASH,
      CASH,
      0,
      8000,
    ],
    [
      'más barata, pagada con crédito',
      27000,
      [2, 12000, 16200],
      CARD,
      CASH,
      0,
      10800,
    ],
    [
      'con la lista del pago la diferencia desaparece',
      27000,
      [2, 25000, 33750],
      CARD,
      CASH,
      0,
      0,
    ],
  ] as [
    string,
    number,
    [number, number, number],
    PriceList,
    PriceList,
    number,
    number,
  ][])('%s', (_name, paid, delivery, original, payment, due, credit) => {
    const q = quote([back(1, paid)], [line(...delivery)], original, payment);
    expect({ due: q.due, credit: q.credit }).toEqual({ due, credit });
  });

  it('sin reemplazo: todo queda a favor y no hay lista', () => {
    expect(quote([back(1, 20000)], [], CASH, null)).toEqual({
      list: null,
      due: 0,
      credit: 20000,
      lines: [],
    });
  });

  it('elegir crédito no cambia el saldo si no hay diferencia para cobrar', () => {
    const q = quote([back(1, 20000)], [line(2, 12000, 16200)], CASH, CARD);
    expect(q).toMatchObject({ list: CASH, credit: 8000 });
  });
});

describe('quoteExchange: a qué precio va lo que se lleva (§4.2)', () => {
  it('devuelve 1 y lleva 2 de la misma prenda: la segunda, al precio de hoy', () => {
    const q = quote([back(1, 20000)], [line(1, 25000, 33750, 2)], CASH, CASH);
    expect(q).toMatchObject({ due: 25000, lines: [45000] });
  });

  it('las unidades pagadas se reparten entre dos talles de la misma prenda sin repetirse', () => {
    const q = quote(
      [back(1, 20000)],
      [line(1, 25000, 33750), line(1, 25000, 33750)],
      CASH,
      CASH,
    );
    expect(q.lines).toEqual([20000, 25000]);
  });

  it('varias por una y una por varias', () => {
    expect(
      quote(
        [back(1, 10000), back(2, 5000, 2)],
        [line(3, 30000, 40500)],
        CASH,
        CASH,
      ).due,
    ).toBe(10000);
    expect(
      quote(
        [back(1, 30000)],
        [line(2, 10000, 13500), line(3, 5000, 6750)],
        CASH,
        CASH,
      ).credit,
    ).toBe(15000);
  });

  it('otra prenda en promo o con precio por cantidad, como en una venta', () => {
    expect(
      quote(
        [back(1, 5000)],
        [line(2, 10000, 13500, 1, { promo: 8000 })],
        CASH,
        CASH,
      ).due,
    ).toBe(3000);
    expect(
      quote(
        [back(1, 5000)],
        [line(2, 4000, 5400, 2, { prices: [[2, 7000]] })],
        CASH,
        CASH,
      ).due,
    ).toBe(2000);
  });

  it('"solo contado" va a su precio efectivo aunque la venta haya sido con crédito', () => {
    const q = quote(
      [back(1, 27000)],
      [line(2, 5000, 0, 1, { cashOnly: true }), line(3, 10000, 13500)],
      CARD,
      CASH,
    );
    expect(q).toMatchObject({ credit: 8500, lines: [5000, 13500] });
  });
});

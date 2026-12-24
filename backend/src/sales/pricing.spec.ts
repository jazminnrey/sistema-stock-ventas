import { PaymentMethod, Prisma, PriceList } from '@prisma/client';
import {
  acceptsCashOnly,
  cashOnlyError,
  installmentAmount,
  priceItems,
  priceListFor,
  quantityTotal,
  splitTotal,
  sum,
  unitPriceFor,
} from './pricing.js';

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

describe('priceListFor', () => {
  it('efectivo, débito, transferencia y QR: lista CASH', () => {
    for (const method of [
      PaymentMethod.CASH,
      PaymentMethod.DEBIT,
      PaymentMethod.TRANSFER,
      PaymentMethod.QR,
    ]) {
      expect(priceListFor([{ method }])).toBe(PriceList.CASH);
    }
  });

  it('con un pago con crédito, toda la venta va a CARD', () => {
    expect(priceListFor([{ method: PaymentMethod.CREDIT }])).toBe(
      PriceList.CARD,
    );
    expect(
      priceListFor([
        { method: PaymentMethod.CASH },
        { method: PaymentMethod.CREDIT },
      ]),
    ).toBe(PriceList.CARD);
  });
});

describe('installmentAmount', () => {
  it('divide el monto por las cuotas', () => {
    expect(installmentAmount(d(39150), 6).toString()).toBe('6525');
    expect(installmentAmount(d(18900), 1).toString()).toBe('18900');
  });

  it('redondea a pesos: desde 50 centavos, hacia arriba', () => {
    expect(installmentAmount(d(10000), 3).toString()).toBe('3333'); // 3333,33
    expect(installmentAmount(d(20000), 3).toString()).toBe('6667'); // 6666,67
    expect(installmentAmount(d(9), 6).toString()).toBe('2'); // 1,50
    expect(installmentAmount(d('1234.5'), 3).toString()).toBe('412'); // 411,50
  });
});

describe('"solo contado" (contrato S4 §3.10.3 y §3.11.1, HU-29)', () => {
  // Datos ficticios, con los montos del ejemplo del plan (CB104-01: $3.500 cada una, 2 por $7.000).
  const oferta = {
    cashPrice: d(4000),
    cardPrice: null,
    promoPrice: d(3500),
    cashOnly: true,
    productName: 'Oferta liquidación',
  };
  const comun = { cashOnly: false, productName: 'Remera' };

  it('CA-29.5: la promo se cobra igual que en las demás', () => {
    const unit = unitPriceFor(oferta, PriceList.CASH);
    expect(unit.toString()).toBe('3500');
    expect(unit.mul(2).toString()).toBe('7000');
  });

  it('sin promo cobra el efectivo', () => {
    expect(
      unitPriceFor({ ...oferta, promoPrice: null }, PriceList.CASH).toString(),
    ).toBe('4000');
  });

  it.each<[PaymentMethod[], boolean]>([
    [['CASH'], true],
    [['QR'], true],
    [['CASH', 'QR'], true],
    [['DEBIT'], true],
    [['TRANSFER'], true],
    [['CASH', 'DEBIT'], true],
    [['QR', 'TRANSFER'], true],
    [['CREDIT'], false],
    [['CASH', 'CREDIT'], false],
    [['DEBIT', 'CREDIT'], false],
  ])('CA-29.4: pagar con %j se acepta: %s', (methods, expected) => {
    expect(acceptsCashOnly(methods.map((method) => ({ method })))).toBe(
      expected,
    );
  });

  it('sin prendas solo contado no hay error', () => {
    expect(cashOnlyError([comun])).toBeNull();
  });

  it('CA-29.4: 400 CASH_ONLY_ITEM con la primera prenda solo contado', () => {
    const error = cashOnlyError([
      comun,
      oferta,
      { ...oferta, productName: 'Otra oferta' },
    ]);
    expect(error?.getResponse()).toEqual({
      statusCode: 400,
      code: 'CASH_ONLY_ITEM',
      message:
        'Oferta liquidación es solo contado: no va con crédito, seña, a cuenta ni a prueba',
    });
  });

  it('a precio tarjeta sin precio tarjeta es un error del sistema', () => {
    expect(() => unitPriceFor(oferta, PriceList.CARD)).toThrow();
  });
});

describe('precios por cantidad (contrato S4 §3.11.2, HU-29)', () => {
  const por = (quantity: number, totalPrice: number) => ({
    quantity,
    totalPrice: d(totalPrice),
  });

  it.each([
    [1, 4000],
    [2, 7000],
    [3, 11000],
    [4, 14000],
    [5, 18000],
  ])(
    'CA-29.6: a $4.000 y 2 por $7.000, llevar %i sale %i',
    (quantity, total) => {
      expect(quantityTotal(quantity, d(4000), [por(2, 7000)]).toNumber()).toBe(
        total,
      );
    },
  );

  it('la cantidad exacta manda, aunque otra combinación sea más barata', () => {
    const list = [por(2, 7000), por(3, 11500)];
    expect(quantityTotal(3, d(4000), list).toNumber()).toBe(11500);
  });

  it('elige la combinación más barata, no la que usa la cantidad más grande', () => {
    // 6 = 3 + 3 ($18.000) y no 5 + 1 ($19.500) ni 2 + 2 + 2 ($21.000).
    const list = [por(2, 7000), por(3, 9000), por(5, 15500)];
    expect(quantityTotal(6, d(4000), list).toNumber()).toBe(18000);
  });

  it('un precio por cantidad más caro que las sueltas no entra en la combinación', () => {
    expect(quantityTotal(3, d(4000), [por(2, 9000)]).toNumber()).toBe(12000);
  });

  it('reparte hacia abajo a pesos y la última línea lleva lo que falta', () => {
    const parts = splitTotal(d(10000), [1, 1, 1]);
    expect(parts.map((p) => p.toNumber())).toEqual([3333, 3333, 3334]);
    expect(splitTotal(d('7000.50'), [2, 1]).map(String)).toEqual([
      '4667',
      '2333.5',
    ]);
  });

  const variant = (productId: number, quantityPrices = [por(2, 7000)]) => ({
    productId,
    cashPrice: d(4000),
    cardPrice: d(5400),
    promoPrice: null,
    quantityPrices,
  });
  const priced = (
    lines: Parameters<typeof priceItems>[0],
    list: PriceList = PriceList.CASH,
  ) =>
    priceItems(lines, list).map((l) => [
      l.unitPrice.toNumber(),
      l.lineTotal.toNumber(),
    ]);

  it('CA-29.6: suma las líneas de la misma prenda y no mezcla prendas distintas', () => {
    expect(
      priced([
        { quantity: 1, variant: variant(1) },
        { quantity: 1, variant: variant(2) },
        { quantity: 1, variant: variant(1) },
      ]),
    ).toEqual([
      [3500, 3500],
      [4000, 4000],
      [3500, 3500],
    ]);
  });

  it('unitPrice es lineTotal ÷ cantidad, con 2 decimales', () => {
    expect(priced([{ quantity: 3, variant: variant(1) }])).toEqual([
      [3666.67, 11000],
    ]);
  });

  it('las unidades sueltas van a la promo si tiene', () => {
    const conPromo = { ...variant(1), promoPrice: d(3800) };
    expect(priced([{ quantity: 3, variant: conPromo }])).toEqual([
      [3600, 10800],
    ]);
  });

  it('CA-29.7: a precio tarjeta no se miran', () => {
    expect(
      priced([{ quantity: 2, variant: variant(1) }], PriceList.CARD),
    ).toEqual([[5400, 10800]]);
  });

  it('CA-29.5: sin precios por cantidad, como siempre', () => {
    expect(
      priced([
        { quantity: 2, variant: variant(1, []) },
        { quantity: 1, variant: variant(1, []) },
      ]),
    ).toEqual([
      [4000, 8000],
      [4000, 4000],
    ]);
  });
});

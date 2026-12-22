import { PaymentMethod, Prisma, PriceList } from '@prisma/client';
import {
  cashOnlyWithCard,
  installmentAmount,
  priceListFor,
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

describe('"solo contado" (contrato S4 §3.10.3, HU-29)', () => {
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

  it('a precio efectivo (efectivo, débito, transferencia o QR) se puede vender', () => {
    expect(cashOnlyWithCard([comun, oferta], PriceList.CASH)).toBeNull();
  });

  it('a precio tarjeta sin prendas solo contado se puede vender', () => {
    expect(cashOnlyWithCard([comun], PriceList.CARD)).toBeNull();
  });

  it('CA-29.4: con crédito, 400 CASH_ONLY_ITEM con la primera prenda solo contado', () => {
    const error = cashOnlyWithCard(
      [comun, oferta, { ...oferta, productName: 'Otra oferta' }],
      PriceList.CARD,
    );
    expect(error?.getResponse()).toEqual({
      statusCode: 400,
      code: 'CASH_ONLY_ITEM',
      message:
        'Oferta liquidación es solo contado: no se puede cobrar con crédito',
    });
  });

  it('a precio tarjeta sin precio tarjeta es un error del sistema', () => {
    expect(() => unitPriceFor(oferta, PriceList.CARD)).toThrow();
  });
});

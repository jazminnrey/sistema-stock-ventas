// Los DTO usan decoradores con metadatos; en la app los carga Nest.
import 'reflect-metadata';
import { PaymentMethod, Prisma, SaleChannel } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  isSalesYear,
  MonthlySalesQuery,
  YEAR_MESSAGE,
} from './dto/monthly-sales.query.js';
import {
  type MonthSale,
  monthInArgentina,
  monthlySales,
} from './month-summary.js';

const D = (v: number | string) => new Prisma.Decimal(v);

function sale(
  at: string,
  payments: [PaymentMethod, number][],
  channel: SaleChannel = SaleChannel.STORE,
): MonthSale {
  const total = payments.reduce((acc, [, a]) => acc + a, 0);
  return {
    createdAt: new Date(at),
    channel,
    total: D(total),
    payments: payments.map(([method, amount]) => ({
      method,
      amount: D(amount),
    })),
  };
}

const month = (r: ReturnType<typeof monthlySales>, m: string) =>
  r.months.find((x) => x.month === m)!;

describe('monthInArgentina', () => {
  it('toma el mes en hora de Argentina (UTC−3)', () => {
    // 31/01 22:00 en Argentina = 01/02 01:00 UTC.
    expect(monthInArgentina(new Date('2026-02-01T01:00:00Z'))).toBe('2026-01');
    expect(monthInArgentina(new Date('2026-02-01T03:00:00Z'))).toBe('2026-02');
  });
});

describe('monthlySales (RF-40, §3.5)', () => {
  it('devuelve los 12 meses de enero a diciembre, también los vacíos', () => {
    const r = monthlySales(2026, [], [], '2026-12');
    expect(r.year).toBe(2026);
    expect(r.months.map((m) => m.month)).toEqual([
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
      '2026-05',
      '2026-06',
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    expect(r.months[0]).toEqual({
      month: '2026-01',
      total: 0,
      salesCount: 0,
      averageTicket: null,
      changePct: null,
      byMethod: [
        { method: 'CASH', amount: 0 },
        { method: 'DEBIT', amount: 0 },
        { method: 'CREDIT', amount: 0 },
        { method: 'TRANSFER', amount: 0 },
        { method: 'QR', amount: 0 },
      ],
      cordoba: { count: 0, amount: 0 },
      exchanges: { count: 0, collected: 0 },
      payroll: { amount: 0 },
      legacy: { garments: 0, collected: 0, unknownMethod: 0 },
      oldDebts: { count: 0, collected: 0 },
    });
  });

  it('suma cada medio por separado; un pago mixto reparte la venta', () => {
    const r = monthlySales(
      2026,
      [
        sale('2026-03-10T15:00:00Z', [['CASH', 10000]]),
        sale('2026-03-11T15:00:00Z', [
          ['CASH', 5000],
          ['CREDIT', 8500],
        ]),
        sale('2026-03-12T15:00:00Z', [['DEBIT', 10000]]),
      ],
      [],
      '2026-12',
    );
    const mar = month(r, '2026-03');
    expect(mar.total).toBe(33500);
    expect(mar.salesCount).toBe(3);
    expect(mar.byMethod).toEqual([
      { method: 'CASH', amount: 15000 },
      { method: 'DEBIT', amount: 10000 },
      { method: 'CREDIT', amount: 8500 },
      { method: 'TRANSFER', amount: 0 },
      { method: 'QR', amount: 0 },
    ]);
  });

  it('Córdoba suma al total y además va aparte', () => {
    const r = monthlySales(
      2026,
      [
        sale('2026-04-01T15:00:00Z', [['CASH', 10000]]),
        sale(
          '2026-04-02T15:00:00Z',
          [['TRANSFER', 12000]],
          SaleChannel.CORDOBA,
        ),
      ],
      [],
      '2026-12',
    );
    const abr = month(r, '2026-04');
    expect(abr.total).toBe(22000);
    expect(abr.salesCount).toBe(2);
    expect(abr.cordoba).toEqual({ count: 1, amount: 12000 });
  });

  it('ticket promedio al peso más cercano, ,5 hacia arriba', () => {
    const r = monthlySales(
      2026,
      [
        sale('2026-05-01T15:00:00Z', [['CASH', 10000]]),
        sale('2026-05-02T15:00:00Z', [['CASH', 10001]]),
        sale('2026-06-01T15:00:00Z', [['CASH', 10000]]),
        sale('2026-06-02T15:00:00Z', [['CASH', 10000]]),
        sale('2026-06-03T15:00:00Z', [['CASH', 10001]]),
      ],
      [],
      '2026-12',
    );
    expect(month(r, '2026-05').averageTicket).toBe(10001); // 10.000,50
    expect(month(r, '2026-06').averageTicket).toBe(10000); // 10.000,33
  });

  it('contra el mes anterior: entero, ,5 lejos del cero; null si el anterior está en 0', () => {
    const r = monthlySales(
      2026,
      [
        sale('2026-01-10T15:00:00Z', [['CASH', 1000]]), // ene: 1.000 (dic 2025 en 0)
        sale('2026-02-10T15:00:00Z', [['CASH', 1025]]), // feb: +2,5% → +3
        sale('2026-03-10T15:00:00Z', [['CASH', 999.375]]), // mar: −2,5% → −3
        sale('2026-04-10T15:00:00Z', [['CASH', 999.375]]), // abr: 0%
        // may en 0 → −100%; jun: el anterior está en 0 → null
      ],
      [],
      '2026-12',
    );
    expect(month(r, '2026-01').changePct).toBeNull();
    expect(month(r, '2026-02').changePct).toBe(3);
    expect(month(r, '2026-03').changePct).toBe(-3);
    expect(month(r, '2026-04').changePct).toBe(0);
    expect(month(r, '2026-05').changePct).toBe(-100);
    expect(month(r, '2026-06').changePct).toBeNull();
  });

  it('enero compara con diciembre del año anterior', () => {
    const r = monthlySales(
      2027,
      [
        sale('2026-12-15T15:00:00Z', [['CASH', 20000]]),
        sale('2027-01-15T15:00:00Z', [['CASH', 25000]]),
      ],
      [],
      '2027-03',
    );
    expect(r.months).toHaveLength(12);
    expect(r.months[0].month).toBe('2027-01');
    expect(r.months[0].changePct).toBe(25);
    // Diciembre del año anterior solo sirve para comparar: no es uno de los 12.
    expect(r.months.some((m) => m.month === '2026-12')).toBe(false);
  });

  it('los meses que todavía no empezaron no se comparan', () => {
    const r = monthlySales(
      2026,
      [sale('2026-06-10T15:00:00Z', [['CASH', 10000]])],
      [],
      '2026-06',
    );
    expect(month(r, '2026-06').changePct).toBeNull(); // mayo en 0
    expect(month(r, '2026-07').changePct).toBeNull(); // sería −100
  });
});

describe('MonthlySalesQuery (§3.5)', () => {
  const errors = (year: unknown) =>
    validateSync(plainToInstance(MonthlySalesQuery, { year })).flatMap((e) =>
      Object.values(e.constraints ?? {}),
    );
  const now = new Date('2027-03-01T12:00:00Z');

  it('acepta un año desde 2026 hasta el actual', () => {
    expect(isSalesYear(2026, now)).toBe(true);
    expect(isSalesYear(2027, now)).toBe(true);
    expect(isSalesYear(2025, now)).toBe(false);
    expect(isSalesYear(2028, now)).toBe(false);
    expect(isSalesYear(2026.5, now)).toBe(false);
  });

  it('el año actual es el de Argentina', () => {
    // 01/01/2027 01:00 UTC = 31/12/2026 22:00 en Argentina.
    expect(isSalesYear(2027, new Date('2027-01-01T01:00:00Z'))).toBe(false);
  });

  it('un año que no sirve da un solo mensaje', () => {
    expect(errors('2026')).toEqual([]);
    expect(errors(undefined)).toEqual([]);
    for (const bad of ['2025', '9999', 'abc', '2026.5', '-2026', '']) {
      expect(errors(bad)).toEqual([YEAR_MESSAGE]);
    }
  });

  it('la diferencia de los cambios suma en el mes y su medio, no en el ticket promedio (S5 §3.7)', () => {
    const r = monthlySales(
      2026,
      [sale('2026-03-10T15:00:00Z', [['CASH', 10000]])],
      [
        {
          createdAt: new Date('2026-04-01T02:00:00Z'), // 31/03 23:00 en Argentina
          payments: [{ method: 'QR', amount: new Prisma.Decimal(3000) }],
        },
      ],
      '2026-12',
    );
    const mar = month(r, '2026-03');
    expect(mar.total).toBe(13000);
    expect(mar.salesCount).toBe(1);
    expect(mar.averageTicket).toBe(10000);
    expect(mar.byMethod.find((b) => b.method === 'QR')?.amount).toBe(3000);
    expect(mar.exchanges).toEqual({ count: 1, collected: 3000 });
  });
});

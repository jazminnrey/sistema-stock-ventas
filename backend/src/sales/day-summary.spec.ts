import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PaymentMethod, Prisma, SaleChannel, SaleStatus } from '@prisma/client';
import { daySummary, type SummarySale } from './day-summary.js';
import { ListSalesQuery } from './dto/list-sales.query.js';
import { salesWhere } from './sales.service.js';

const d = (v: number | string) => new Prisma.Decimal(v);

function sale(
  payments: [PaymentMethod, number | string][],
  over: Partial<SummarySale> = {},
): SummarySale {
  const total = payments.reduce((acc, [, a]) => acc.plus(a), d(0));
  return {
    status: SaleStatus.COMPLETED,
    channel: SaleChannel.STORE,
    total,
    payments: payments.map(([method, amount]) => ({
      method,
      amount: d(amount),
    })),
    ...over,
  };
}

describe('daySummary (contrato S4 §3.4)', () => {
  it('lo cubierto con saldo a favor va aparte y no suma en lo cobrado (S5 §7.3)', () => {
    const result = daySummary(
      '2026-12-24',
      [
        sale([['CASH', 10000]], { total: d(30000) }),
        sale([], { total: d(12000) }),
        sale([], { total: d(5000), status: SaleStatus.VOIDED }),
        sale([['QR', 7000]]),
      ],
      [],
    );
    expect(result).toMatchObject({
      total: 17000,
      salesCount: 3,
      storeCredit: { count: 2, amount: 32000 },
    });
    expect(result.byChannel[0].amount).toBe(17000);
  });

  it('el ejemplo aprobado: efectivo, mixto efectivo + crédito y una anulada', () => {
    const result = daySummary(
      '2026-12-18',
      [
        sale([['CASH', 10000]]),
        sale([
          ['CASH', 5000],
          ['CREDIT', 8500],
        ]),
        sale([['TRANSFER', 7000]], { status: SaleStatus.VOIDED }),
      ],
      [],
    );
    expect(result).toEqual({
      date: '2026-12-18',
      total: 23500,
      salesCount: 2,
      byMethod: [
        { method: 'CASH', amount: 15000, count: 2 },
        { method: 'DEBIT', amount: 0, count: 0 },
        { method: 'CREDIT', amount: 8500, count: 1 },
        { method: 'TRANSFER', amount: 0, count: 0 },
        { method: 'QR', amount: 0, count: 0 },
      ],
      byChannel: [
        { channel: 'STORE', amount: 23500, count: 2 },
        { channel: 'CORDOBA', amount: 0, count: 0 },
      ],
      voided: { count: 1, amount: 7000 },
      exchanges: { count: 0, collected: 0 },
      payroll: { count: 0, amount: 0 },
      legacy: { garments: 0, collected: 0, unknownMethod: 0 },
      storeCredit: { count: 0, amount: 0 },
      oldDebts: { count: 0, collected: 0 },
    });
  });

  it('la diferencia de un cambio suma en el total y en su medio, sin contar como venta (S5 §3.7)', () => {
    const result = daySummary(
      '2026-12-18',
      [sale([['CASH', 10000]])],
      [
        { payments: [{ method: 'CASH', amount: new Prisma.Decimal(2500) }] },
        { payments: [] },
      ],
    );
    expect(result.total).toBe(12500);
    expect(result.salesCount).toBe(1);
    expect(result.byMethod[0]).toEqual({
      method: 'CASH',
      amount: 12500,
      count: 1,
    });
    expect(result.byChannel[0]).toEqual({
      channel: 'STORE',
      amount: 10000,
      count: 1,
    });
    expect(result.exchanges).toEqual({ count: 2, collected: 2500 });
  });

  it('día sin ventas: todo en 0, con los 5 medios y los 2 canales', () => {
    const result = daySummary('2026-12-17', [], []);
    expect(result.total).toBe(0);
    expect(result.salesCount).toBe(0);
    expect(result.byMethod).toHaveLength(5);
    expect(result.byChannel).toHaveLength(2);
    expect(result.voided).toEqual({ count: 0, amount: 0 });
  });

  it('Córdoba va en su canal; los centavos se suman sin errores de coma flotante', () => {
    const result = daySummary(
      '2026-12-18',
      [
        sale([['QR', '0.10']]),
        sale([['QR', '0.20']], { channel: SaleChannel.CORDOBA }),
      ],
      [],
    );
    expect(result.total).toBe(0.3);
    expect(result.byMethod.find((m) => m.method === 'QR')).toEqual({
      method: 'QR',
      amount: 0.3,
      count: 2,
    });
    expect(result.byChannel).toEqual([
      { channel: 'STORE', amount: 0.1, count: 1 },
      { channel: 'CORDOBA', amount: 0.2, count: 1 },
    ]);
  });
});

describe('salesWhere (contrato S4 §3.3)', () => {
  const day = (from: string, to: string) => ({
    gte: new Date(`${from}T03:00:00Z`),
    lt: new Date(`${to}T03:00:00Z`),
  });

  it('sin fechas: hoy', () => {
    expect(salesWhere({}, '2026-12-18')).toEqual({
      createdAt: day('2026-12-18', '2026-12-19'),
    });
  });

  it('un día con date, un rango con from/to, y uno solo de from/to es ese día', () => {
    expect(salesWhere({ date: '2026-12-10' }).createdAt).toEqual(
      day('2026-12-10', '2026-12-11'),
    );
    expect(
      salesWhere({ from: '2026-12-01', to: '2026-12-18' }).createdAt,
    ).toEqual(day('2026-12-01', '2026-12-19'));
    expect(salesWhere({ from: '2026-12-05' }).createdAt).toEqual(
      day('2026-12-05', '2026-12-06'),
    );
    expect(salesWhere({ to: '2026-12-05' }).createdAt).toEqual(
      day('2026-12-05', '2026-12-06'),
    );
  });

  it('vendedora, medio (al menos un pago), canal y estado', () => {
    expect(
      salesWhere(
        {
          sellerId: 3,
          method: PaymentMethod.CREDIT,
          channel: SaleChannel.CORDOBA,
          status: SaleStatus.VOIDED,
        },
        '2026-12-18',
      ),
    ).toEqual({
      createdAt: day('2026-12-18', '2026-12-19'),
      sellerId: 3,
      payments: { some: { method: 'CREDIT' } },
      channel: 'CORDOBA',
      status: 'VOIDED',
    });
  });
});

describe('ListSalesQuery (mensajes aprobados en HU-13)', () => {
  const messages = async (plain: object) => {
    const errors = await validate(plainToInstance(ListSalesQuery, plain), {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    return errors.flatMap((e) => Object.values(e.constraints ?? {}));
  };

  it('sin nada es válido (hoy)', async () => {
    expect(await messages({})).toEqual([]);
  });

  it('date junto con from o to', async () => {
    expect(await messages({ date: '2026-12-18', from: '2026-12-01' })).toEqual([
      'Elegí un día o un rango, no los dos',
    ]);
  });

  it('rango al revés y de más de 366 días', async () => {
    expect(await messages({ from: '2026-12-18', to: '2026-12-01' })).toEqual([
      'La fecha desde no puede ser posterior a la fecha hasta',
    ]);
    expect(await messages({ from: '2025-01-01', to: '2026-12-18' })).toEqual([
      'El rango puede ser de hasta 366 días',
    ]);
  });

  it('vendedora, medio, canal y estado inválidos', async () => {
    expect(
      await messages({
        sellerId: 'ana',
        method: 'VOUCHER',
        channel: 'ONLINE',
        status: 'PENDING',
      }),
    ).toEqual([
      'Elegí una vendedora válida',
      'El medio de pago tiene que ser efectivo, débito, crédito, transferencia o QR',
      'El lugar de venta tiene que ser el local o Córdoba',
      'El estado tiene que ser completada o anulada',
    ]);
  });

  it('sellerId llega como número', () => {
    expect(plainToInstance(ListSalesQuery, { sellerId: '7' }).sellerId).toBe(7);
  });
});

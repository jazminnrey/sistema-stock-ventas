import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { type PriceList, UserRole } from '@prisma/client';
import request from 'supertest';
import {
  lastBusinessDay,
  toDateColumn,
} from '../src/closed-days/business-days.js';
import { todayInArgentina } from '../src/common/date-range.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import {
  createTestApp,
  createUser,
  PASSWORD,
  resetDatabase,
  seedCatalog,
} from './e2e-app.js';

const EXPIRES = lastBusinessDay(todayInArgentina(), new Set());

// HU-26, parte 2: pagar una venta con saldo a favor (contrato S5 §7).
describe('Usar un saldo a favor (HU-26)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: string;
  let employee: string;
  /** Variantes por nombre (datos ficticios), con stock 10. */
  let v: Record<string, number>;
  const cashFlag = process.env.CASH_ENABLED;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const get = (path: string, token = employee) =>
    http().get(`/api${path}`).set('Authorization', `Bearer ${token}`);
  const post = (path: string, body: object, token = employee) =>
    http()
      .post(`/api${path}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const one = (name: string, quantity = 1) => [
    { variantId: v[name], quantity },
  ];
  const cash = (amount: number) => [{ method: 'CASH', amount }];

  /** Un saldo que salió de devolver una compra hecha con esa lista. */
  async function credit(
    amount: number,
    list: PriceList = 'CASH',
    expiresOn = EXPIRES,
  ) {
    const user = await prisma.user.findFirstOrThrow();
    const sale = await prisma.sale.create({
      data: { priceList: list, total: amount, sellerId: user.id },
    });
    const { storeCredit } = await prisma.exchange.create({
      data: {
        saleId: sale.id,
        userId: user.id,
        reason: 'x',
        returnedTotal: amount,
        deliveredTotal: 0,
        requestId: randomUUID(),
        requestHash: 'x',
        storeCredit: {
          create: {
            holderName: 'Clienta De Prueba',
            holderPhone: '351 000-0000',
            originalAmount: amount,
            expiresOn: toDateColumn(expiresOn),
            issuedById: user.id,
          },
        },
      },
      select: { storeCredit: { select: { id: true } } },
    });
    return storeCredit!.id;
  }

  const sell = (
    items: object[],
    id: number,
    amount: number,
    payments: object[] = [],
    extra: object = {},
  ) =>
    post('/sales', {
      items,
      payments,
      storeCredit: { id, amount },
      requestId: randomUUID(),
      ...extra,
    });
  const preview = (items: object[], storeCreditId: number, priceList: string) =>
    post('/sales/preview', { items, storeCreditId, priceList });
  const available = async (id: number) =>
    (await get(`/store-credits/${id}`).expect(200)).body.availableAmount;
  const stockOf = async (id: number) =>
    (await prisma.productVariant.findUniqueOrThrow({ where: { id } })).stock;

  beforeEach(async () => {
    delete process.env.CASH_ENABLED;
    await resetDatabase(prisma);
    await seedCatalog(prisma);
    await createUser(prisma, 'jefa', UserRole.OWNER);
    await createUser(prisma, 'zoe', UserRole.EMPLOYEE);
    const login = async (username: string) =>
      (
        await http()
          .post('/api/auth/login')
          .send({ username, password: PASSWORD })
      ).body.accessToken as string;
    owner = await login('jefa');
    employee = await login('zoe');
    const category = await prisma.category.create({ data: { name: 'Ropa' } });
    const size = await prisma.size.findFirstOrThrow({ where: { label: 'M' } });
    const product = async (
      code: string,
      cashPrice: number,
      cashOnly = false,
    ) => {
      const row = await prisma.product.create({
        data: {
          code,
          name: `Prenda ${code}`,
          categoryId: category.id,
          cashPrice,
          cardPrice: cashOnly ? null : cashPrice * 1.35,
          cardSurchargePct: cashOnly ? null : 35,
          cashOnly,
          variants: { create: [{ sizeId: size.id, stock: 10 }] },
        },
        include: { variants: true },
      });
      return row.variants[0].id;
    };
    v = {
      top: await product('T-01', 12000),
      remera: await product('R-01', 20000),
      campera: await product('C-01', 30000),
      contado: await product('K-01', 25000, true),
    };
  });
  afterAll(() => {
    if (cashFlag === undefined) delete process.env.CASH_ENABLED;
    else process.env.CASH_ENABLED = cashFlag;
  });

  it('en partes y en distintas ventas; el resto se paga y solo eso cuenta como cobrado', async () => {
    const id = await credit(20000);
    // Descarta la venta de origen, que acá no tiene pagos.
    await prisma.sale.updateMany({
      data: { createdAt: new Date('2026-01-05T15:00:00Z') },
    });
    const quote = await preview(one('top'), id, 'CASH').expect(200);
    expect(quote.body).toMatchObject({
      priceList: 'CASH',
      total: 12000,
      amountDue: 0,
      storeCredit: {
        id,
        holderName: 'Clienta De Prueba',
        expiresOn: EXPIRES,
        available: 20000,
        covered: 12000,
        used: 12000,
        remaining: 8000,
      },
    });
    expect(await available(id)).toBe(20000); // la cotización no guarda nada

    const first = await sell(one('top'), id, 12000).expect(201);
    expect(first.body).toMatchObject({
      total: 12000,
      payments: [],
      storeCredit: {
        id,
        holderName: 'Clienta De Prueba',
        covered: 12000,
        used: 12000,
      },
    });
    expect(await available(id)).toBe(8000);
    expect(await stockOf(v.top)).toBe(9);

    const second = await sell(one('campera'), id, 8000, [
      { method: 'TRANSFER', amount: 10000 },
      ...cash(12000),
    ]).expect(201);
    const { body } = await get(`/store-credits/${id}`).expect(200);
    expect(body).toMatchObject({
      status: 'USED',
      originalAmount: 20000,
      availableAmount: 0,
      expiresOn: EXPIRES,
      uses: [
        { saleId: first.body.id, amount: 12000, seller: { name: 'zoe' } },
        { saleId: second.body.id, amount: 8000, seller: { name: 'zoe' } },
      ],
    });
    expect(body).not.toHaveProperty('holderPhone');

    const { body: day } = await get('/sales/summary').expect(200);
    expect(day).toMatchObject({
      total: 22000,
      salesCount: 2,
      storeCredit: { count: 2, amount: 20000 },
    });
    expect(day.byChannel[0].amount).toBe(22000);
    const list = await get('/sales').expect(200);
    expect(
      list.body.items.map((s: { usesStoreCredit: boolean }) => [
        s.usesStoreCredit,
      ]),
    ).toEqual([[true], [true]]);
  });

  it('si el saldo viene de una compra con crédito y alcanza, va a precio tarjeta (§7.2)', async () => {
    const id = await credit(27000, 'CARD');
    const quote = await preview(one('remera'), id, 'CASH').expect(200);
    expect(quote.body).toMatchObject({
      priceList: 'CARD',
      total: 27000,
      amountDue: 0,
      storeCredit: { used: 27000, remaining: 0 },
    });
    const res = await sell(one('remera'), id, 27000).expect(201);
    expect(res.body.priceList).toBe('CARD');
  });

  it('si no alcanza, el precio depende de cómo se paga el resto', async () => {
    const id = await credit(20000);
    const inCash = await preview(one('campera'), id, 'CASH').expect(200);
    expect(inCash.body).toMatchObject({ total: 30000, amountDue: 10000 });
    const onCard = await post('/sales/preview', {
      items: one('campera'),
      storeCreditId: id,
      priceList: 'CARD',
      installments: 1,
    }).expect(200);
    expect(onCard.body).toMatchObject({
      total: 40500,
      amountDue: 20500,
      installmentAmount: 20500,
    });
    await sell(one('campera'), id, 20000, [
      { method: 'CREDIT', amount: 20500, installments: 1 },
    ]).expect(201);
  });

  it('si con efectivo la diferencia desaparece, no se cobra ni sobra saldo', async () => {
    const id = await credit(27000, 'CARD');
    // A tarjeta serían $ 32.400; a efectivo, $ 24.000.
    const quote = await preview(one('top', 2), id, 'CASH').expect(200);
    expect(quote.body).toMatchObject({
      priceList: 'CASH',
      total: 24000,
      amountDue: 0,
      storeCredit: { covered: 24000, used: 27000, remaining: 0 },
    });
    const res = await sell(one('top', 2), id, 27000).expect(201);
    expect(res.body.storeCredit).toMatchObject({
      covered: 24000,
      used: 27000,
    });
    expect(await available(id)).toBe(0);
  });

  it('solo contado: con saldo sí; si falta plata, no con crédito', async () => {
    const id = await credit(27000, 'CARD');
    const quote = await preview(one('contado'), id, 'CARD').expect(200);
    expect(quote.body).toMatchObject({ total: 25000, amountDue: 0 });
    const more = await preview(one('contado', 2), id, 'CARD').expect(400);
    expect(more.body.code).toBe('CASH_ONLY_ITEM');
  });

  it('de una seña va a precio efectivo; de una cuenta, a tarjeta', async () => {
    const user = await prisma.user.findFirstOrThrow();
    for (const [kind, priceList] of [
      ['RESERVATION', 'CASH'],
      ['ACCOUNT', 'CARD'],
    ]) {
      const { credit: row } = await prisma.reservation.create({
        data: {
          customer: { create: { name: 'Otra Clienta' } },
          kind,
          status: 'CANCELLED',
          total: 50000,
          paid: 50000,
          description: 'x',
          credit: {
            create: {
              holderName: 'Otra Clienta',
              holderPhone: '',
              originalAmount: 50000,
              expiresOn: toDateColumn(EXPIRES),
              issuedById: user.id,
            },
          },
        },
        select: { credit: { select: { id: true } } },
      });
      const quote = await preview(one('remera'), row!.id, 'CASH').expect(200);
      expect(quote.body.priceList).toBe(priceList);
    }
  });

  it('al anular la venta, el saldo vuelve con el mismo vencimiento', async () => {
    const id = await credit(20000);
    const { body } = await sell(one('top'), id, 12000).expect(201);
    expect(await available(id)).toBe(8000);
    await post(
      `/sales/${body.id}/void`,
      { reason: 'Mal cargada' },
      owner,
    ).expect(200);
    expect((await get(`/store-credits/${id}`)).body).toMatchObject({
      status: 'AVAILABLE',
      availableAmount: 20000,
      expiresOn: EXPIRES,
      uses: [],
    });
    expect(await stockOf(v.top)).toBe(10);
  });

  it('vencido, gastado o inexistente no se usa ni aparece para usar', async () => {
    const old = await credit(5000, 'CASH', '2026-01-10');
    const spent = await credit(12000);
    const fresh = await credit(9000);
    await sell(one('top'), spent, 12000).expect(201);
    const code = async (id: number) =>
      (await preview(one('remera'), id, 'CASH')).body.code;
    expect(await code(old)).toBe('STORE_CREDIT_EXPIRED');
    expect(await code(spent)).toBe('STORE_CREDIT_USED');
    expect(await code(99)).toBe('STORE_CREDIT_NOT_FOUND');
    const ids = async (extra: string) =>
      (await get(`/store-credits?q=prueba${extra}`).expect(200)).body.items.map(
        (c: { id: number }) => c.id,
      );
    expect(await ids('')).toEqual([fresh, spent, old]);
    expect(await ids('&usable=true')).toEqual([fresh]);
    await get('/store-credits?q=prueba&usable=si').expect(400);
  });

  it('un reintento no lo gasta dos veces, y dos ventas a la vez tampoco', async () => {
    const id = await credit(20000);
    const requestId = randomUUID();
    const again = () => sell(one('top'), id, 12000, [], { requestId });
    const [a, b] = await Promise.all([again(), again()]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body.id).toBe(b.body.id);
    expect(await available(id)).toBe(8000);
    expect(await stockOf(v.top)).toBe(9);

    const other = await credit(12000);
    const both = await Promise.all([
      sell(one('top'), other, 12000),
      sell(one('top'), other, 12000),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await stockOf(v.top)).toBe(8);
  });

  it('con caja abierta, solo entra el efectivo del resto, y el reintento da la misma venta', async () => {
    process.env.CASH_ENABLED = 'true';
    const ownerId = (await prisma.user.findFirstOrThrow()).id;
    await prisma.cashReserve.create({
      data: { amount: 0, initializedById: ownerId },
    });
    const { id: cashSessionId } = await prisma.cashSession.create({
      data: { shift: 'MORNING', openingCount: 0, openedById: ownerId },
    });
    const id = await credit(20000);
    const requestId = randomUUID();
    const pay = () =>
      sell(one('campera'), id, 20000, cash(10000), {
        requestId,
        cashSessionId,
      });
    const first = await pay().expect(201);
    expect((await pay().expect(201)).body.id).toBe(first.body.id);
    const movements = await prisma.cashMovement.findMany();
    expect(movements.map((m) => m.amount.toNumber())).toEqual([10000]);
  });

  it('valida: importe confirmado, pagos, pedido y Córdoba; si algo falla no se guarda nada', async () => {
    const id = await credit(20000);
    const changed = await sell(one('top'), id, 20000).expect(409);
    expect(changed.body.code).toBe('STORE_CREDIT_CHANGED');
    const short = await sell(one('campera'), id, 20000, cash(9000)).expect(400);
    expect(short.body.message).toBe('Los pagos tienen que sumar $ 10.000');
    const over = await sell(one('top'), id, 12000, cash(1000)).expect(400);
    expect(over.body.code).toBe('PAYMENTS_TOTAL_MISMATCH');
    await sell(one('top'), id, 12000, [], { requestId: undefined }).expect(400);
    await sell(one('top'), id, 12000, [], { channel: 'CORDOBA' }).expect(400);
    await sell(one('top'), id, 0).expect(400);
    await post('/sales', { items: one('top'), payments: [] }).expect(400);
    expect(await available(id)).toBe(20000);
    expect(await stockOf(v.top)).toBe(10);
    expect(await prisma.storeCreditUse.count()).toBe(0);
  });
});

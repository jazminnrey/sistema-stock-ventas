import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import {
  createTestApp,
  createUser,
  PASSWORD,
  resetDatabase,
  seedCatalog,
} from './e2e-app.js';
import {
  fromDateColumn,
  lastBusinessDay,
} from '../src/closed-days/business-days.js';
import { todayInArgentina } from '../src/common/date-range.js';

describe('Señas y abonos', () => {
  let app: INestApplication,
    db: PrismaService,
    token: string,
    variantId: number,
    customerId: number;
  const flags = { ...process.env };
  const http = () => request(app.getHttpServer());
  const get = (path: string) =>
    http()
      .get('/api/' + path)
      .auth(token, { type: 'bearer' });
  const post = (path: string, data: object) =>
    http()
      .post('/api/' + path)
      .auth(token, { type: 'bearer' })
      .send({ requestId: randomUUID(), ...data });
  const book = () => ({
    items: [{ variantId, quantity: 1 }],
    customerId,
    total: 100,
    payment: { method: 'CREDIT', amount: 30, installments: 3 },
  });
  beforeAll(async () => {
    process.env.CASH_ENABLED = 'true';
    process.env.RESERVATIONS_ENABLED = 'true';
    const ctx = await createTestApp();
    app = ctx.app;
    db = ctx.prisma;
  });
  afterAll(async () => {
    process.env = flags;
    await app.close();
  });
  beforeEach(async () => {
    await resetDatabase(db);
    await seedCatalog(db);
    await createUser(db, 'demo', 'OWNER');
    token = (
      await http()
        .post('/api/auth/login')
        .send({ username: 'demo', password: PASSWORD })
    ).body.accessToken;
    customerId = (
      await post('reservations/customers', {
        name: 'Prueba',
        phone: '0000000',
      }).expect(201)
    ).body.id;
    const size = await db.size.findFirstOrThrow();
    const product = await db.product.create({
      data: {
        code: 'TEST',
        name: 'Prenda',
        category: { create: { name: 'Ficticia' } },
        cost: 20,
        cashPrice: 100,
        promoPrice: 60,
        cardPrice: 135,
        cardSurchargePct: 35,
        variants: { create: { sizeId: size.id, color: '', stock: 1 } },
      },
      include: { variants: true },
    });
    variantId = product.variants[0].id;
  });
  it('congela el efectivo sin promo y no duplica cobros ni stock', async () => {
    const quote = await http()
      .post('/api/reservations/preview')
      .auth(token, { type: 'bearer' })
      .send({ items: book().items })
      .expect(200);
    expect(quote.body.total).toBe(100);
    const dto = { ...book(), requestId: randomUUID() };
    await post('reservations', dto).expect(201);
    await post('reservations', dto).expect(201);
    await post('reservations', book()).expect(409);
    const path = 'reservations/1/payments';
    await post(path, { payment: { method: 'CASH', amount: 40 } }).expect(409);
    await post('cash/reserve', { amount: 0 }).expect(201);
    await post('cash/sessions', { shift: 'MORNING', counted: 100 }).expect(201);
    const pay = {
      payment: { method: 'CASH', amount: 40 },
      cashSessionId: 1,
      requestId: randomUUID(),
    };
    await post(path, pay).expect(201);
    await post(path, pay).expect(201);
    await post(path, { payment: { method: 'QR', amount: 31 } }).expect(400);
    const responses = await Promise.all([
      post(path, { payment: { method: 'QR', amount: 30 } }),
      post(path, { payment: { method: 'QR', amount: 30 } }),
    ]);
    expect(responses.map((x) => x.status).sort()).toEqual([201, 400]);
    expect(await db.sale.count()).toBe(1);
    expect(await db.salePayment.count()).toBe(3);
    expect(await db.stockMovement.count()).toBe(1);
    expect((await db.productVariant.findFirstOrThrow()).stock).toBe(0);
    expect((await get('cash/status')).body.session.expected).toBe(140);
    expect((await get('reservations')).body[0]).toMatchObject({
      status: 'PAID',
      balance: 0,
    });
    await post('reservations/1/cancel', { reason: 'Error' }).expect(400);
  });
  it('una prenda solo contado no se seña, pero una seña de antes se cobra o se cancela', async () => {
    const product = await db.product.findFirstOrThrow();
    await db.productVariant.update({
      where: { id: variantId },
      data: { stock: 3 },
    });
    await post('reservations', book()).expect(201);
    await post('reservations', book()).expect(201);
    await db.product.update({
      where: { id: product.id },
      data: { cashOnly: true, cardPrice: null, cardSurchargePct: null },
    });
    const res = await post('reservations', book()).expect(400);
    expect(res.body.code).toBe('CASH_ONLY_ITEM');
    expect((await db.productVariant.findFirstOrThrow()).stock).toBe(1);
    const paid = await post('reservations/1/payments', {
      payment: { method: 'TRANSFER', amount: 70 },
    }).expect(201);
    expect(paid.body.status).toBe('PAID');
    await post('reservations/2/cancel', { reason: 'Cambio de idea' }).expect(
      201,
    );
    expect((await db.productVariant.findFirstOrThrow()).stock).toBe(2);
  });
  it('al cancelar repone una vez y genera saldo por el total abonado', async () => {
    await post('reservations', book()).expect(201);
    await post('reservations/1/payments', {
      payment: { method: 'DEBIT', amount: 20 },
    }).expect(201);
    await post('reservations/1/cancel', { reason: 'Cambio de idea' }).expect(
      201,
    );
    await post('reservations/1/cancel', { reason: 'Error' }).expect(400);
    const credit = await db.storeCredit.findFirstOrThrow();
    expect(credit.originalAmount.toNumber()).toBe(50);
    expect(fromDateColumn(credit.expiresOn)).toBe(
      lastBusinessDay(todayInArgentina(), new Set()),
    );
    expect((await db.productVariant.findFirstOrThrow()).stock).toBe(1);
    expect(await db.stockMovement.count()).toBe(2);
    expect(await db.cashMovement.count()).toBe(0);
  });
  it('abona una cuenta previa sin inventar stock ni ventas', async () => {
    await db.reservation.create({
      data: {
        customerId,
        kind: 'ACCOUNT',
        description: 'Ejemplo',
        legacyKey: 'ficticia',
        total: 200,
        paid: 150,
      },
    });
    await post('reservations/1/payments', {
      payment: { method: 'TRANSFER', amount: 50 },
    }).expect(201);
    expect((await get('reservations')).body[0]).toMatchObject({
      status: 'PAID',
      balance: 0,
    });
    expect(await db.sale.count()).toBe(0);
    expect(await db.stockMovement.count()).toBe(0);
  });
});

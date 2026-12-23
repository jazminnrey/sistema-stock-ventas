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

describe('Caja, reserva y trazabilidad (HU-23, 27 y 28)', () => {
  let app: INestApplication, db: PrismaService, owner: string, staff: string;
  const flag = process.env.CASH_ENABLED;
  const http = () => request(app.getHttpServer());
  const get = (path = 'status', token = staff) =>
    http()
      .get('/api/cash/' + path)
      .auth(token, { type: 'bearer' });
  const post = (path: string, data: object, token = staff) =>
    http()
      .post('/api/' + (path.startsWith('sales') ? path : 'cash/' + path))
      .auth(token, { type: 'bearer' })
      .send({ requestId: randomUUID(), ...data });
  const open = (counted = 100) =>
    post('sessions', { shift: 'MORNING', counted });
  const move = {
    sessionId: 1,
    amount: 60,
    reason: 'Prueba',
    source: 'DRAWER',
    destination: 'RESERVE',
  };
  beforeAll(async () => {
    process.env.CASH_ENABLED = 'true';
    const ctx = await createTestApp();
    app = ctx.app;
    db = ctx.prisma;
  });
  afterAll(async () => {
    if (flag === undefined) delete process.env.CASH_ENABLED;
    else process.env.CASH_ENABLED = flag;
    await app.close();
  });
  beforeEach(async () => {
    await resetDatabase(db);
    async function login(username: string, role: 'OWNER' | 'EMPLOYEE') {
      await createUser(db, username, role);
      return (
        await http()
          .post('/api/auth/login')
          .send({ username, password: PASSWORD })
      ).body.accessToken as string;
    }
    owner = await login('jefa', 'OWNER');
    staff = await login('vendedora', 'EMPLOYEE');
    await post('reserve', { amount: 0 }, owner).expect(201);
  });
  it('evita superposición, doble pase, exceso de fondos y filtración de reserva', async () => {
    await post('reserve', { amount: 1 }).expect(403);
    await post('reserve', { amount: 1 }, owner).expect(409);
    expect(
      (await Promise.all([open(), open()])).map((x) => x.status).sort(),
    ).toEqual([201, 409]);
    const dto = { ...move, requestId: randomUUID() };
    const [a, b] = await Promise.all([
      post('transfers', dto),
      post('transfers', dto),
    ]);
    expect(a.status).toBe(201);
    expect(a.body).toEqual(b.body);
    await post('transfers', { ...dto, amount: 1 }).expect(409);
    expect((await get()).body).not.toHaveProperty('reserveAmount');
    expect((await get('status', owner)).body).toMatchObject({
      reserveAmount: 60,
      session: { expected: 40 },
    });
    const reverse = {
      ...move,
      source: 'RESERVE',
      destination: 'DRAWER',
      amount: 10,
    };
    await post('transfers', reverse).expect(403);
    await post('transfers', reverse, owner).expect(201);
    const out = {
      sessionId: 1,
      kind: 'WITHDRAWAL',
      source: 'RESERVE',
      amount: 40,
      reason: 'Retiro',
    };
    const results = await Promise.all([
      post('outflows', out),
      post('outflows', out),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    await get('alerts').expect(403);
    expect((await get('alerts', owner)).body.items).toHaveLength(1);
    await post('outflows', {
      ...out,
      source: 'DRAWER',
      amount: 0.25,
      kind: 'EXPENSE',
    }).expect(201);
    expect((await get('status', owner)).body).toMatchObject({
      reserveAmount: 10,
      session: { expected: 49.75 },
    });
    expect(await db.cashMovement.count()).toBe(4);
    await expect(db.cashMovement.deleteMany()).rejects.toThrow();
  });
  it('exige motivo y autorización, congela egresos y abre por el conteo real', async () => {
    await open().expect(201);
    await post('sessions/1/close', { counted: 95 }).expect(202);
    await post('transfers', move).expect(409);
    await post('sessions/1/approve', { attemptId: 1 }, owner).expect(409);
    await post('sessions/1/justify', {
      attemptId: 1,
      reason: 'Faltante',
    }).expect(200);
    await post('sessions/1/approve', { attemptId: 1 }).expect(403);
    await post('sessions/1/approve', { attemptId: 1 }, owner).expect(200);
    await open(90).expect(409);
    await post('sessions', {
      shift: 'AFTERNOON',
      counted: 90,
      reason: 'Recuento',
    }).expect(201);
    expect((await get()).body.session.expected).toBe(90);
    expect((await get('alerts', owner)).body.items).toHaveLength(2);
  });
  it('rechaza intentos sustituidos y valores inválidos', async () => {
    await open().expect(201);
    for (const amount of [0, -1, 1.123])
      await post('transfers', { ...move, amount }).expect(400);
    await post('transfers', { ...move, reason: '  ' }).expect(400);
    await post('sessions/1/close', { counted: 101 }).expect(202);
    await post('sessions/1/justify', {
      attemptId: 1,
      reason: 'Recuento',
    }).expect(200);
    await post('sessions/1/close', { counted: 99 }).expect(202);
    await post('sessions/1/approve', { attemptId: 1 }, owner).expect(409);
    expect((await get()).body.session.pendingClose.difference).toBe(-1);
  });
  it('integra venta mixta, reintento, anulación y revisión sin tocar stock cerrado', async () => {
    await seedCatalog(db);
    const size = await db.size.findFirstOrThrow();
    const product = await db.product.create({
      data: {
        code: 'TEST',
        name: 'Ficticia',
        category: { create: { name: 'Ejemplo' } },
        cost: 20,
        cashPrice: 100,
        cardPrice: 135,
        cardSurchargePct: 35,
        variants: { create: { sizeId: size.id, color: '', stock: 5 } },
      },
      include: { variants: true },
    });
    const variantId = product.variants[0].id;
    const items = [{ variantId, quantity: 1 }];
    const payments = [
      { method: 'CASH', amount: 30 },
      { method: 'QR', amount: 70 },
    ];
    await post('sales', { items, payments }).expect(409);
    await post('sales', {
      items,
      payments: [{ method: 'TRANSFER', amount: 100 }],
    }).expect(201);
    await open().expect(201);
    const body = { items, payments, requestId: randomUUID(), cashSessionId: 1 };
    const sale = await post('sales', body).expect(201);
    await post('sales', body).expect(201);
    expect((await get()).body.session.expected).toBe(130);
    const voidBody = { reason: 'Error', fictitiousCashPayment: true };
    await post('sales/' + sale.body.id + '/void', voidBody, owner).expect(200);
    expect((await get()).body.session.expected).toBe(100);
    const second = await post('sales', {
      ...body,
      requestId: randomUUID(),
    }).expect(201);
    await post('sessions/1/close', { counted: 130 }).expect(200);
    await post('sales/' + second.body.id + '/void', voidBody, owner).expect(
      202,
    );
    expect(
      (await db.productVariant.findUniqueOrThrow({ where: { id: variantId } }))
        .stock,
    ).toBe(3);
    expect(
      (await db.sale.findUniqueOrThrow({ where: { id: second.body.id } }))
        .status,
    ).toBe('COMPLETED');
    expect((await get('alerts', owner)).body.items[0].type).toBe('VOID_REVIEW');
  });
});

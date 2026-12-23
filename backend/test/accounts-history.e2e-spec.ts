import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { todayInArgentina } from '../src/common/date-range.js';
import { runImportCuentas } from '../prisma/import-cuentas.js';
import {
  createTestApp,
  createUser,
  PASSWORD,
  resetDatabase,
  seedCatalog,
} from './e2e-app.js';

/** Anular un fiado, historial de caja e importación de cuentas (contrato S7). Datos ficticios. */
describe('Anular fiado, historial de caja e importar cuentas', () => {
  let app: INestApplication,
    db: PrismaService,
    owner: string,
    employee: string,
    variantId: number,
    customerId: number;
  const flags = { ...process.env };
  const http = () => request(app.getHttpServer());
  const get = (path: string, token: string) =>
    http()
      .get('/api/' + path)
      .auth(token, { type: 'bearer' });
  const post = (path: string, data: object, token: string) =>
    http()
      .post('/api/' + path)
      .auth(token, { type: 'bearer' })
      .send({ requestId: randomUUID(), ...data });
  const login = async (username: string) =>
    (
      await http()
        .post('/api/auth/login')
        .send({ username, password: PASSWORD })
    ).body.accessToken as string;
  const stock = async () =>
    (await db.productVariant.findUniqueOrThrow({ where: { id: variantId } }))
      .stock;

  beforeAll(async () => {
    process.env.CASH_ENABLED = 'true';
    process.env.RESERVATIONS_ENABLED = 'true';
    ({ app, prisma: db } = await createTestApp());
  });
  afterAll(async () => {
    process.env = flags;
    await app.close();
  });
  beforeEach(async () => {
    await resetDatabase(db);
    await seedCatalog(db);
    await createUser(db, 'jefa', 'OWNER');
    await createUser(db, 'zoe', 'EMPLOYEE');
    owner = await login('jefa');
    employee = await login('zoe');
    customerId = (
      await post('reservations/customers', { name: 'Ficticia' }, employee)
    ).body.id;
    const size = await db.size.findFirstOrThrow();
    const category = await db.category.create({ data: { name: 'Ficticia' } });
    const product = await db.product.create({
      data: {
        code: 'F-01',
        name: 'Remera ficticia',
        categoryId: category.id,
        cost: 20,
        cashPrice: 100,
        cardPrice: 135,
        cardSurchargePct: 35,
        variants: { create: { sizeId: size.id, color: '', stock: 5 } },
      },
      include: { variants: true },
    });
    variantId = product.variants[0].id;
    await post('cash/reserve', { amount: 500 }, owner).expect(201);
    await post(
      'cash/sessions',
      { shift: 'MORNING', counted: 1000 },
      employee,
    ).expect(201);
  });

  it('solo la jefa anula un fiado: vuelve el stock y lo abonado queda a favor', async () => {
    await post(
      'reservations',
      {
        kind: 'ACCOUNT',
        items: [{ variantId, quantity: 2 }],
        customerId,
        total: 270,
        payment: { method: 'QR', amount: 70 },
      },
      employee,
    ).expect(201);
    expect(await stock()).toBe(3);
    const denied = await post(
      'reservations/1/cancel',
      { reason: 'Se arrepintió' },
      employee,
    ).expect(403);
    expect(denied.body.code).toBe('FORBIDDEN');
    const res = await post(
      'reservations/1/cancel',
      { reason: 'Se arrepintió' },
      owner,
    ).expect(201);
    expect(res.body.status).toBe('CANCELLED');
    expect(await stock()).toBe(5);
    const back = await db.stockMovement.findFirstOrThrow({
      where: { type: 'SALE_VOID' },
    });
    expect(back).toMatchObject({
      quantity: 2,
      reason: 'Anulación de venta a cuenta #1 · Se arrepintió',
    });
    const credit = await db.storeCredit.findFirstOrThrow();
    expect(credit.originalAmount.toNumber()).toBe(70);
    expect((await get('reservations/debtors', owner)).body).toEqual([]);
  });

  it('el historial muestra apertura, movimientos con el efectivo que queda y respeta permisos', async () => {
    await post(
      'reservations',
      {
        kind: 'ACCOUNT',
        items: [{ variantId, quantity: 1 }],
        customerId,
        total: 135,
        payment: { method: 'CASH', amount: 35 },
        cashSessionId: 1,
      },
      employee,
    ).expect(201);
    await post(
      'cash/outflows',
      {
        sessionId: 1,
        source: 'DRAWER',
        kind: 'EXPENSE',
        amount: 100,
        reason: 'Bolsas',
      },
      employee,
    );
    const today = todayInArgentina();
    const res = await get('cash/history', employee).expect(200);
    expect(res.body.date).toBe(today);
    const [s] = res.body.sessions;
    expect(s).toMatchObject({
      shift: 'MORNING',
      status: 'OPEN',
      openingCount: 1000,
    });
    expect(s.movements[0]).toMatchObject({
      kind: 'RESERVATION',
      amount: 35,
      drawerAfter: 1035,
      reservationId: 1,
      createdBy: { name: 'zoe' },
    });
    expect(s.expected).toBe(s.movements.at(-1).drawerAfter);
    const other = await get('cash/history?date=2026-01-02', employee).expect(
      403,
    );
    expect(other.body.message).toBe(
      'Solo la jefa puede ver los días anteriores',
    );
    const old = await get('cash/history?date=2026-01-02', owner).expect(200);
    expect(old.body.sessions).toEqual([]);
    await get('cash/history?date=ayer', owner).expect(400);
  });

  it('la importación prueba sin guardar, guarda con --apply y no duplica al volver a correr', async () => {
    const file = fileURLToPath(
      new URL('./fixtures/cuentas-ficticias.csv', import.meta.url),
    );
    const dry = await runImportCuentas(db, {
      file,
      user: 'jefa',
      apply: false,
    });
    expect(dry.toImport).toHaveLength(3);
    expect(dry.skipped.map((s) => s.row)).toEqual([5, 6, 7, 8]);
    expect(await db.reservation.count()).toBe(0);
    const done = await runImportCuentas(db, {
      file,
      user: 'jefa',
      apply: true,
    });
    expect(done.customersNew).toBe(2);
    const again = await runImportCuentas(db, {
      file,
      user: 'jefa',
      apply: true,
    });
    expect(again).toMatchObject({ toImport: [], already: 3 });
    expect(await db.reservation.count()).toBe(3);
    expect(await db.stockMovement.count()).toBe(0);
    const debtors = (await get('reservations/debtors', owner)).body;
    expect(debtors).toEqual([
      expect.objectContaining({
        customer: expect.objectContaining({ name: 'Ficticia Uno' }),
        debt: 35000,
        count: 2,
      }),
    ]);
    // La deuda importada se abona como cualquier otra, sin inventar ventas.
    const pay = await post(
      `reservations/customers/${debtors[0].customer.id}/payments`,
      { payment: { method: 'TRANSFER', amount: 35000 } },
      employee,
    ).expect(201);
    expect(pay.body.debt).toBe(0);
    expect(await db.sale.count()).toBe(0);
    await expect(
      runImportCuentas(db, { file, user: 'zoe', apply: true }),
    ).rejects.toThrow('no hay una jefa activa con usuario zoe');
  });
});

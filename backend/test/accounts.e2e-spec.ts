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

/** Cuentas (fiado), clientas y abonos a la deuda (HU-19, HU-20, HU-21). Datos ficticios. */
describe('Cuentas y clientas', () => {
  let app: INestApplication,
    db: PrismaService,
    owner: string,
    employee: string,
    variantId: number,
    cashOnlyId: number,
    customerId: number;
  const flags = { ...process.env };
  const http = () => request(app.getHttpServer());
  const get = (path: string, token = employee) =>
    http()
      .get('/api/' + path)
      .auth(token, { type: 'bearer' });
  const post = (path: string, data: object, token = employee) =>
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
  const fiado = (quantity: number, extra: object = {}) => ({
    kind: 'ACCOUNT',
    items: [{ variantId, quantity }],
    customerId,
    total: 135 * quantity,
    ...extra,
  });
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
    // Teléfono opcional (decisión del 23/12/2026).
    customerId = (
      await post('reservations/customers', { name: 'Clienta ficticia' }).expect(
        201,
      )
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
        promoPrice: 80,
        variants: { create: { sizeId: size.id, color: '', stock: 5 } },
      },
      include: { variants: true },
    });
    variantId = product.variants[0].id;
    const cashOnly = await db.product.create({
      data: {
        code: 'F-02',
        name: 'Liquidación ficticia',
        categoryId: category.id,
        cashOnly: true,
        cost: 10,
        cashPrice: 50,
        variants: { create: { sizeId: size.id, color: '', stock: 5 } },
      },
      include: { variants: true },
    });
    cashOnlyId = cashOnly.variants[0].id;
  });

  it('el fiado va a precio tarjeta sin promo y no acepta prendas solo contado', async () => {
    const quote = await post('reservations/preview', {
      kind: 'ACCOUNT',
      items: [{ variantId, quantity: 2 }],
      requestId: undefined,
    }).expect(200);
    expect(quote.body.total).toBe(270);
    const cashOnly = await post('reservations/preview', {
      kind: 'ACCOUNT',
      items: [{ variantId: cashOnlyId, quantity: 1 }],
      requestId: undefined,
    }).expect(400);
    expect(cashOnly.body.code).toBe('CASH_ONLY_ITEM');
    // La seña sigue a precio efectivo sin promo.
    const sena = await post('reservations/preview', {
      items: [{ variantId, quantity: 1 }],
      requestId: undefined,
    }).expect(200);
    expect(sena.body.total).toBe(100);
  });

  it('anotar a cuenta baja el stock una vez, sin venta, y suma a la deuda', async () => {
    const dto = { ...fiado(2), requestId: randomUUID() };
    const res = await post('reservations', dto).expect(201);
    expect(res.body).toMatchObject({ status: 'PENDING', balance: 270 });
    await post('reservations', dto).expect(201); // reintento: no duplica
    expect(await stock()).toBe(3);
    const moves = await db.stockMovement.findMany();
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({
      type: 'SALE',
      quantity: -2,
      stockAfter: 3,
      saleId: null,
      reason: 'Venta a cuenta #' + res.body.id,
    });
    expect(await db.sale.count()).toBe(0);
    const debtors = await get('reservations/debtors').expect(200);
    expect(debtors.body).toEqual([
      expect.objectContaining({
        customer: expect.objectContaining({ id: customerId }),
        debt: 270,
        count: 1,
      }),
    ]);
  });

  it('valida la entrega, el stock y que la seña lleve pago', async () => {
    await post(
      'reservations',
      fiado(1, { payment: { method: 'QR', amount: 136 } }),
    ).expect(400);
    const sinStock = await post('reservations', fiado(6)).expect(409);
    expect(sinStock.body.code).toBe('INSUFFICIENT_STOCK');
    const sena = await post('reservations', {
      items: [{ variantId, quantity: 1 }],
      customerId,
      total: 100,
    }).expect(400);
    expect(sena.body.message).toEqual(['Ingresá la seña']);
    expect(await stock()).toBe(5);
  });

  it('con entrega igual al total queda saldada y se registra la venta a precio tarjeta', async () => {
    const res = await post(
      'reservations',
      fiado(1, { payment: { method: 'CREDIT', amount: 135, installments: 3 } }),
    ).expect(201);
    expect(res.body.status).toBe('PAID');
    const sale = await db.sale.findFirstOrThrow({ include: { items: true } });
    expect(sale).toMatchObject({
      priceList: 'CARD',
      notes: 'Venta a cuenta #1',
    });
    expect(sale.total.toNumber()).toBe(135);
    expect(sale.items[0].unitPrice.toNumber()).toBe(135);
    expect(await stock()).toBe(4); // no se descuenta dos veces
  });

  it('el abono a la deuda va primero a la cuenta más vieja y el efectivo entra al turno', async () => {
    await post('reservations', fiado(1)).expect(201); // #1: 135
    await post('reservations', fiado(2)).expect(201); // #2: 270
    await post('cash/reserve', { amount: 0 }, owner).expect(201);
    await post('cash/sessions', { shift: 'MORNING', counted: 1000 }).expect(
      201,
    );
    const path = `reservations/customers/${customerId}/payments`;
    const over = await post(path, {
      payment: { method: 'CASH', amount: 406 },
      cashSessionId: 1,
    }).expect(400);
    expect(over.body.message).toEqual(['El abono supera la deuda']);
    const dto = {
      payment: { method: 'CASH', amount: 200 },
      cashSessionId: 1,
      requestId: randomUUID(),
    };
    const res = await post(path, dto).expect(201);
    await post(path, dto).expect(201); // reintento: no duplica
    expect(res.body).toMatchObject({
      customerId,
      debt: 205,
      applied: [
        { id: 1, amount: 135, status: 'PAID' },
        { id: 2, amount: 65, status: 'PENDING' },
      ],
    });
    expect(await db.cashMovement.count()).toBe(2);
    expect((await get('cash/status')).body.session.expected).toBe(1200);
    expect(await db.sale.count()).toBe(1);
    const rest = await post(path, {
      payment: { method: 'TRANSFER', amount: 205 },
    }).expect(201);
    expect(rest.body.debt).toBe(0);
    expect(await db.sale.count()).toBe(2);
    expect((await get('reservations/debtors')).body).toEqual([]);
    const none = await post(path, {
      payment: { method: 'QR', amount: 1 },
    }).expect(400);
    expect(none.body.message).toEqual(['La clienta no tiene deuda']);
  });

  it('la ficha muestra la deuda y los registros, y se puede editar la clienta', async () => {
    await post('reservations', fiado(1)).expect(201);
    const ficha = await get(`reservations/customers/${customerId}`).expect(200);
    expect(ficha.body).toMatchObject({
      id: customerId,
      name: 'Clienta ficticia',
      phone: null,
      debt: 135,
    });
    expect(ficha.body.records).toHaveLength(1);
    const edit = await http()
      .patch(`/api/reservations/customers/${customerId}`)
      .auth(employee, { type: 'bearer' })
      .send({ name: 'Otra ficticia', phone: '000-0000' })
      .expect(200);
    expect(edit.body).toMatchObject({
      name: 'Otra ficticia',
      phone: '000-0000',
    });
    const cleared = await http()
      .patch(`/api/reservations/customers/${customerId}`)
      .auth(employee, { type: 'bearer' })
      .send({ phone: '' })
      .expect(200);
    expect(cleared.body.phone).toBeNull();
    const missing = await get('reservations/customers/999').expect(404);
    expect(missing.body).toMatchObject({
      code: 'NOT_FOUND',
      message: 'No encontramos esa clienta',
    });
  });
});

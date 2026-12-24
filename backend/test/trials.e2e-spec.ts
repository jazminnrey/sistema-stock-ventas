import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { todayInArgentina } from '../src/common/date-range.js';
import {
  createTestApp,
  createUser,
  PASSWORD,
  resetDatabase,
  seedCatalog,
} from './e2e-app.js';

/**
 * Prendas a prueba (Córdoba y empleadas), fichas con precio efectivo y descontado del sueldo (contrato S7).
 * Datos ficticios.
 */
describe('A prueba y precio efectivo de empleadas', () => {
  let app: INestApplication,
    db: PrismaService,
    owner: string,
    employee: string,
    variantId: number,
    customerId: number,
    staffId: number;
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
  const record = async (id: number) =>
    (await get('reservations', owner)).body.find(
      (r: { id: number }) => r.id === id,
    );
  const trial = (customer: number, extra: object = {}) =>
    post(
      'reservations',
      {
        kind: 'TRIAL',
        items: [{ variantId, quantity: 1 }],
        customerId: customer,
        total: 90,
        ...extra,
      },
      employee,
    );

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
      await post(
        'reservations/customers',
        { name: 'Clienta ficticia' },
        employee,
      )
    ).body.id;
    staffId = (
      await post(
        'reservations/customers',
        { name: 'Empleada ficticia' },
        employee,
      )
    ).body.id;
    const size = await db.size.findFirstOrThrow();
    const category = await db.category.create({ data: { name: 'Ficticia' } });
    // Efectivo 100, promo 90, tarjeta 135.
    const product = await db.product.create({
      data: {
        code: 'F-01',
        name: 'Remera ficticia',
        categoryId: category.id,
        cost: 20,
        cashPrice: 100,
        promoPrice: 90,
        cardPrice: 135,
        cardSurchargePct: 35,
        variants: { create: { sizeId: size.id, color: '', stock: 5 } },
      },
      include: { variants: true },
    });
    variantId = product.variants[0].id;
    await post(
      'cash/sessions',
      { shift: 'MORNING', counted: 1000 },
      employee,
    ).expect(201);
  });

  it('Córdoba a prueba: queda apartada al precio promo y, al pagar, es una venta de Córdoba', async () => {
    const res = await trial(customerId, { channel: 'CORDOBA' }).expect(201);
    expect(res.body).toMatchObject({ status: 'PENDING', balance: 90 });
    expect(await stock()).toBe(4);
    const movement = await db.stockMovement.findFirstOrThrow({
      where: { reservationId: res.body.id },
    });
    expect(movement.type).toBe('RESERVATION');
    // Se paga entera y no con crédito.
    await post(
      'reservations/' + res.body.id + '/payments',
      { payment: { method: 'TRANSFER', amount: 50 } },
      employee,
    ).expect(400);
    await post(
      'reservations/' + res.body.id + '/payments',
      { payment: { method: 'CREDIT', amount: 90, installments: 1 } },
      employee,
    ).expect(400);
    const paid = await post(
      'reservations/' + res.body.id + '/payments',
      { payment: { method: 'TRANSFER', amount: 90 } },
      employee,
    ).expect(201);
    expect(paid.body.status).toBe('PAID');
    const sale = await db.sale.findUniqueOrThrow({
      where: { id: paid.body.saleId },
      include: { items: true },
    });
    expect(sale.channel).toBe('CORDOBA');
    expect(sale.priceList).toBe('CASH');
    expect(sale.total.toNumber()).toBe(90);
    // No se descuenta dos veces.
    expect(await stock()).toBe(4);
    expect(await db.stockMovement.count({ where: { variantId } })).toBe(1);
  });

  it('la devolvió: vuelve a estar disponible y no se cobra', async () => {
    const res = await trial(customerId).expect(201);
    await post('reservations/' + res.body.id + '/return', {}, employee)
      .expect(201)
      .expect((r) => expect(r.body.status).toBe('RETURNED'));
    expect(await stock()).toBe(5);
    expect((await record(res.body.id)).status).toBe('RETURNED');
    await post('reservations/' + res.body.id + '/return', {}, employee).expect(
      400,
    );
    // Una seña no se "devuelve".
    const sena = await post(
      'reservations',
      {
        items: [{ variantId, quantity: 1 }],
        customerId,
        total: 100,
        payment: { method: 'TRANSFER', amount: 10 },
      },
      employee,
    ).expect(201);
    await post('reservations/' + sena.body.id + '/return', {}, employee).expect(
      400,
    );
  });

  it('una prenda solo contado no sale a prueba, pero la que ya salió se cobra o se devuelve', async () => {
    const first = await trial(customerId).expect(201);
    const second = await trial(customerId, { channel: 'CORDOBA' }).expect(201);
    await db.product.updateMany({
      data: { cashOnly: true, cardPrice: null, cardSurchargePct: null },
    });
    for (const channel of ['STORE', 'CORDOBA']) {
      const res = await trial(customerId, { channel }).expect(400);
      expect(res.body.code).toBe('CASH_ONLY_ITEM');
    }
    expect(await stock()).toBe(3);
    await post(
      'reservations/' + first.body.id + '/return',
      {},
      employee,
    ).expect(201);
    await post(
      'reservations/' + second.body.id + '/payments',
      { payment: { method: 'TRANSFER', amount: 90 } },
      employee,
    ).expect(201);
    expect(await stock()).toBe(4);
  });

  it('se la queda a cuenta: pasa a fiado a precio tarjeta sin mover el stock otra vez', async () => {
    const res = await trial(customerId).expect(201);
    const account = await post(
      'reservations/' + res.body.id + '/to-account',
      {},
      employee,
    ).expect(201);
    expect(account.body).toMatchObject({ kind: 'ACCOUNT', balance: 135 });
    expect(await stock()).toBe(4);
    const debtors = (await get('reservations/debtors', employee)).body;
    expect(debtors).toMatchObject([
      { customer: { id: customerId }, debt: 135 },
    ]);
  });

  it('solo la jefa marca la ficha con precio efectivo; el fiado de esa ficha va a ese precio', async () => {
    await http()
      .patch('/api/reservations/customers/' + staffId)
      .auth(employee, { type: 'bearer' })
      .send({ cashPrice: true })
      .expect(403);
    await http()
      .patch('/api/reservations/customers/' + staffId)
      .auth(owner, { type: 'bearer' })
      .send({ cashPrice: true })
      .expect(200)
      .expect((r) => expect(r.body.cashPrice).toBe(true));
    const preview = await http()
      .post('/api/reservations/preview')
      .auth(employee, { type: 'bearer' })
      .send({
        kind: 'ACCOUNT',
        customerId: staffId,
        items: [{ variantId, quantity: 1 }],
      })
      .expect(200);
    expect(preview.body.total).toBe(90);
    await post(
      'reservations',
      {
        kind: 'ACCOUNT',
        items: [{ variantId, quantity: 1 }],
        customerId: staffId,
        total: 90,
      },
      employee,
    ).expect(201);
    // A prueba que pasa a cuenta: conserva el precio efectivo.
    const t = await trial(staffId).expect(201);
    const account = await post(
      'reservations/' + t.body.id + '/to-account',
      {},
      employee,
    ).expect(201);
    expect(account.body.balance).toBe(90);
  });

  it('descontado del sueldo: solo la jefa, solo fichas con precio efectivo, no entra en la caja y va aparte', async () => {
    await db.customer.update({
      where: { id: staffId },
      data: { cashPrice: true },
    });
    const t = await trial(staffId).expect(201);
    const payroll = { method: 'PAYROLL', amount: 90 };
    const denied = await post(
      'reservations/' + t.body.id + '/payments',
      { payment: payroll },
      employee,
    ).expect(403);
    expect(denied.body.code).toBe('FORBIDDEN');
    const other = await trial(customerId).expect(201);
    await post(
      'reservations/' + other.body.id + '/payments',
      { payment: payroll },
      owner,
    ).expect(400);
    // Una venta común no acepta este medio.
    await post(
      'sales',
      {
        items: [{ variantId, quantity: 1 }],
        payments: [payroll],
      },
      owner,
    ).expect(400);
    const paid = await post(
      'reservations/' + t.body.id + '/payments',
      { payment: payroll },
      owner,
    ).expect(201);
    expect(paid.body.status).toBe('PAID');
    const cash = (await get('cash/status', owner)).body;
    expect(cash.session.expected).toBe(1000);
    expect(cash.session.otherMethods).toEqual([]);
    const day = (await get('sales/summary?date=' + todayInArgentina(), owner))
      .body;
    expect(day.payroll).toEqual({ count: 1, amount: 90 });
    expect(day.total).toBe(90);
    // También abona la cuenta de esa ficha.
    await post(
      'reservations',
      {
        kind: 'ACCOUNT',
        items: [{ variantId, quantity: 1 }],
        customerId: staffId,
        total: 90,
      },
      employee,
    ).expect(201);
    const debt = await post(
      'reservations/customers/' + staffId + '/payments',
      { payment: { method: 'PAYROLL', amount: 40 } },
      owner,
    ).expect(201);
    expect(debt.body.debt).toBe(50);
  });

  it('a prueba no se cobra al salir y Córdoba no va como seña', async () => {
    await trial(customerId, {
      payment: { method: 'TRANSFER', amount: 90 },
    }).expect(400);
    await post(
      'reservations',
      {
        items: [{ variantId, quantity: 1 }],
        customerId,
        total: 100,
        channel: 'CORDOBA',
        payment: { method: 'CASH', amount: 10 },
      },
      employee,
    ).expect(400);
  });
});

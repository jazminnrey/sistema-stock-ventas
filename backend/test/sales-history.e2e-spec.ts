import type { INestApplication } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import {
  createTestApp,
  createUser,
  PASSWORD,
  resetDatabase,
  seedCatalog,
} from './e2e-app.js';

// HU-13: historial de ventas con filtros y resumen del día (RF-27, RF-39; contrato S4 §3.3 y §3.4).
describe('Historial de ventas y resumen del día (HU-13)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: string;
  let employee: string;
  let ownerId: number;
  let employeeId: number;
  /** Variante con stock de sobra (datos ficticios). */
  let variantId: number;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const get = (token: string, path: string) =>
    http().get(path).set('Authorization', `Bearer ${token}`);

  async function login(username: string) {
    const res = await http()
      .post('/api/auth/login')
      .send({ username, password: PASSWORD });
    return res.body.accessToken as string;
  }

  /** Vende 1 unidad (precio efectivo $10.000, tarjeta $13.500) y la deja con la fecha pedida. */
  async function sell(
    token: string,
    payments: object[],
    opts: { channel?: string; at?: string } = {},
  ) {
    const res = await http()
      .post('/api/sales')
      .set('Authorization', `Bearer ${token}`)
      .send({
        items: [{ variantId, quantity: 1 }],
        payments,
        ...(opts.channel ? { channel: opts.channel } : {}),
      })
      .expect(201);
    const id = res.body.id as number;
    if (opts.at) {
      await prisma.sale.update({
        where: { id },
        data: { createdAt: new Date(opts.at) },
      });
    }
    return id;
  }

  const voidSale = (id: number) =>
    http()
      .post(`/api/sales/${id}/void`)
      .set('Authorization', `Bearer ${owner}`)
      .send({ reason: 'Cambio de talle' })
      .expect(200);

  const ids = (res: request.Response) =>
    (res.body.items as { id: number }[]).map((s) => s.id);

  beforeEach(async () => {
    await resetDatabase(prisma);
    await seedCatalog(prisma);
    ownerId = (await createUser(prisma, 'jefa', UserRole.OWNER)).id;
    employeeId = (await createUser(prisma, 'zoe', UserRole.EMPLOYEE)).id;
    owner = await login('jefa');
    employee = await login('zoe');
    const size = await prisma.size.findFirstOrThrow({ where: { label: 'M' } });
    const category = await prisma.category.create({
      data: { name: 'Remeras' },
    });
    const product = await prisma.product.create({
      data: {
        code: 'R-01',
        name: 'Remera lisa',
        categoryId: category.id,
        cost: 5000,
        cashPrice: 10000,
        cardPrice: 13500,
        cardSurchargePct: 35,
        variants: { create: { sizeId: size.id, color: 'Negro', stock: 100 } },
      },
      include: { variants: true },
    });
    variantId = product.variants[0].id;
  });

  const CASH = [{ method: 'CASH', amount: 10000 }];

  describe('GET /sales con filtros (CA-13.1)', () => {
    it('rango de días en hora de Argentina, inclusive, la más nueva primero', async () => {
      // 30/11 23:30 AR (afuera), 01/12 00:10 AR, 10/12 y 18/12 23:59 AR (adentro), 19/12 00:00 AR (afuera).
      const before = await sell(owner, CASH, { at: '2026-12-01T02:30:00Z' });
      const first = await sell(owner, CASH, { at: '2026-12-01T03:10:00Z' });
      const middle = await sell(owner, CASH, { at: '2026-12-10T15:00:00Z' });
      const last = await sell(owner, CASH, { at: '2026-12-19T02:59:00Z' });
      const after = await sell(owner, CASH, { at: '2026-12-19T03:00:00Z' });

      const res = await get(
        employee,
        '/api/sales?from=2026-12-01&to=2026-12-18',
      ).expect(200);
      expect(ids(res)).toEqual([last, middle, first]);
      expect(res.body).toMatchObject({ total: 3, page: 1, pageSize: 30 });
      expect(ids(res)).not.toContain(before);
      expect(ids(res)).not.toContain(after);
    });

    it('con una sola de las fechas es ese día; date sigue andando como en el Sprint 3', async () => {
      const a = await sell(owner, CASH, { at: '2026-12-10T15:00:00Z' });
      await sell(owner, CASH, { at: '2026-12-11T15:00:00Z' });
      for (const q of ['from=2026-12-10', 'to=2026-12-10', 'date=2026-12-10']) {
        expect(ids(await get(owner, `/api/sales?${q}`).expect(200))).toEqual([
          a,
        ]);
      }
    });

    it('vendedora, canal y estado', async () => {
      const at = '2026-12-10T15:00:00Z';
      const byOwner = await sell(owner, CASH, { at });
      const byZoe = await sell(employee, CASH, { at });
      const cordoba = await sell(employee, CASH, { at, channel: 'CORDOBA' });
      await voidSale(byOwner);
      const day = '/api/sales?date=2026-12-10';

      expect(ids(await get(owner, `${day}&sellerId=${employeeId}`))).toEqual([
        cordoba,
        byZoe,
      ]);
      expect(ids(await get(owner, `${day}&sellerId=${ownerId}`))).toEqual([
        byOwner,
      ]);
      expect(ids(await get(owner, `${day}&channel=CORDOBA`))).toEqual([
        cordoba,
      ]);
      expect(ids(await get(owner, `${day}&channel=STORE`))).toEqual([
        byZoe,
        byOwner,
      ]);
      expect(ids(await get(owner, `${day}&status=VOIDED`))).toEqual([byOwner]);
      expect(ids(await get(owner, `${day}&status=COMPLETED`))).toEqual([
        cordoba,
        byZoe,
      ]);
      // Combinados.
      expect(
        ids(await get(owner, `${day}&sellerId=${employeeId}&channel=STORE`)),
      ).toEqual([byZoe]);
    });

    it('medio de pago: entra la que tiene al menos un pago con ese medio (pago mixto)', async () => {
      const at = '2026-12-10T15:00:00Z';
      const cash = await sell(owner, CASH, { at });
      const mixed = await sell(
        owner,
        [
          { method: 'CASH', amount: 5000 },
          { method: 'CREDIT', amount: 8500, installments: 3 },
        ],
        { at },
      );
      const qr = await sell(owner, [{ method: 'QR', amount: 10000 }], { at });
      const day = '/api/sales?date=2026-12-10';
      expect(ids(await get(owner, `${day}&method=CASH`))).toEqual([
        mixed,
        cash,
      ]);
      expect(ids(await get(owner, `${day}&method=CREDIT`))).toEqual([mixed]);
      expect(ids(await get(owner, `${day}&method=QR`))).toEqual([qr]);
      expect(ids(await get(owner, `${day}&method=DEBIT`))).toEqual([]);
    });

    it('una vendedora que no existe trae la página vacía', async () => {
      await sell(owner, CASH);
      const res = await get(owner, '/api/sales?sellerId=999999').expect(200);
      expect(res.body).toEqual({ items: [], total: 0, page: 1, pageSize: 30 });
    });

    it('la empleada también filtra (decisión #9) y nada lleva costo ni recargo (CA-13.7)', async () => {
      await sell(owner, CASH);
      const res = await get(
        employee,
        `/api/sales?sellerId=${ownerId}&method=CASH`,
      ).expect(200);
      expect(res.body.items).toHaveLength(1);
      expect(Object.keys(res.body.items[0]).sort()).toEqual(
        [
          'channel',
          'createdAt',
          'id',
          'itemCount',
          'methods',
          'seller',
          'status',
          'total',
          'usesStoreCredit',
        ].sort(),
      );
    });

    it.each([
      [
        'date con from',
        'date=2026-12-10&from=2026-12-01',
        'Elegí un día o un rango, no los dos',
      ],
      [
        'desde posterior a hasta',
        'from=2026-12-18&to=2026-12-01',
        'La fecha desde no puede ser posterior a la fecha hasta',
      ],
      [
        'más de 366 días',
        'from=2025-12-01&to=2026-12-18',
        'El rango puede ser de hasta 366 días',
      ],
      ['vendedora inválida', 'sellerId=ana', 'Elegí una vendedora válida'],
      [
        'medio que no existe',
        'method=VOUCHER',
        'El medio de pago tiene que ser efectivo, débito, crédito, transferencia o QR',
      ],
      [
        'canal inválido',
        'channel=ONLINE',
        'El lugar de venta tiene que ser el local o Córdoba',
      ],
      [
        'estado inválido',
        'status=PENDING',
        'El estado tiene que ser completada o anulada',
      ],
      [
        'fecha mal escrita',
        'from=18/12/2026',
        'La fecha tiene que tener el formato aaaa-mm-dd',
      ],
    ])('%s: 400 VALIDATION_ERROR', async (_, query, message) => {
      const res = await get(owner, `/api/sales?${query}`).expect(400);
      expect(res.body).toEqual({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: [message],
      });
    });

    it('sin sesión: 401', async () => {
      await http().get('/api/sales?from=2026-12-01&to=2026-12-18').expect(401);
    });
  });

  describe('GET /sales/summary (CA-13.2, 13.3, 13.6)', () => {
    it('el ejemplo aprobado: efectivo, mixto y una anulada aparte; jefa y empleada lo ven', async () => {
      const at = '2026-12-18T15:00:00Z';
      await sell(employee, CASH, { at });
      await sell(
        employee,
        [
          { method: 'CASH', amount: 5000 },
          { method: 'CREDIT', amount: 8500, installments: 3 },
        ],
        { at },
      );
      const toVoid = await sell(
        employee,
        [{ method: 'TRANSFER', amount: 10000 }],
        { at, channel: 'CORDOBA' },
      );
      await voidSale(toVoid);
      // Otro día: no cuenta.
      await sell(owner, CASH, { at: '2026-12-17T15:00:00Z' });

      for (const token of [owner, employee]) {
        const res = await get(
          token,
          '/api/sales/summary?date=2026-12-18',
        ).expect(200);
        expect(res.body).toEqual({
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
          voided: { count: 1, amount: 10000 },
          exchanges: { count: 0, collected: 0 },
          payroll: { count: 0, amount: 0 },
          legacy: { garments: 0, collected: 0, unknownMethod: 0 },
          storeCredit: { count: 0, amount: 0 },
          oldDebts: { count: 0, collected: 0 },
        });
      }
    });

    it('cuenta por el día en que se cargó, aunque se haya anulado otro día', async () => {
      const id = await sell(owner, CASH, { at: '2026-12-17T15:00:00Z' });
      await voidSale(id); // se anula hoy
      const res = await get(owner, '/api/sales/summary?date=2026-12-17').expect(
        200,
      );
      expect(res.body).toMatchObject({
        total: 0,
        salesCount: 0,
        voided: { count: 1, amount: 10000 },
      });
    });

    it('sin fecha: hoy en Argentina', async () => {
      await sell(owner, CASH);
      const res = await get(owner, '/api/sales/summary').expect(200);
      expect(res.body.date).toBe(
        new Intl.DateTimeFormat('en-CA', {
          timeZone: 'America/Argentina/Buenos_Aires',
        }).format(new Date()),
      );
      expect(res.body.total).toBe(10000);
    });

    it('fecha mal escrita: 400; sin sesión: 401', async () => {
      const res = await get(owner, '/api/sales/summary?date=18-12-2026').expect(
        400,
      );
      expect(res.body.message).toEqual([
        'La fecha tiene que tener el formato aaaa-mm-dd',
      ]);
      await http().get('/api/sales/summary').expect(401);
    });

    it('GET /sales/:id sigue andando (summary no se lee como id)', async () => {
      const id = await sell(owner, CASH);
      await get(owner, `/api/sales/${id}`).expect(200);
    });
  });
});

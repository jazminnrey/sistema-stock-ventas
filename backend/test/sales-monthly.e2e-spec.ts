import type { INestApplication } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { currentYear } from '../src/sales/dto/monthly-sales.query.js';
import {
  createTestApp,
  createUser,
  PASSWORD,
  resetDatabase,
  seedCatalog,
} from './e2e-app.js';

interface Month {
  month: string;
  total: number;
  salesCount: number;
  averageTicket: number | null;
  changePct: number | null;
  byMethod: { method: string; amount: number }[];
  cordoba: { count: number; amount: number };
}

// HU-14: ventas por mes (RF-40; contrato S4 §3.5).
describe('Ventas por mes (HU-14)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: string;
  let employee: string;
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
    payments: object[],
    at: string,
    channel?: string,
  ): Promise<number> {
    const res = await http()
      .post('/api/sales')
      .set('Authorization', `Bearer ${owner}`)
      .send({
        items: [{ variantId, quantity: 1 }],
        payments,
        ...(channel ? { channel } : {}),
      })
      .expect(201);
    const id = res.body.id as number;
    await prisma.sale.update({
      where: { id },
      data: { createdAt: new Date(at) },
    });
    return id;
  }

  const CASH = [{ method: 'CASH', amount: 10000 }];
  const MIXED = [
    { method: 'CASH', amount: 5000 },
    { method: 'CREDIT', amount: 8500, installments: 3 },
  ];

  beforeEach(async () => {
    await resetDatabase(prisma);
    await seedCatalog(prisma);
    await createUser(prisma, 'jefa', UserRole.OWNER);
    await createUser(prisma, 'zoe', UserRole.EMPLOYEE);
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

  const monthOf = (res: request.Response, m: string) =>
    (res.body.months as Month[]).find((x) => x.month === m)!;

  it('los 12 meses con medios, ticket, variación y Córdoba; sin anuladas (CA-14.1 a 14.3)', async () => {
    await sell(CASH, '2025-12-10T15:00:00Z'); // dic 2025: solo para comparar enero
    await sell(CASH, '2026-01-10T15:00:00Z');
    await sell(CASH, '2026-02-01T01:00:00Z'); // 31/01 22:00 en Argentina: cuenta en enero
    await sell(MIXED, '2026-02-10T15:00:00Z');
    await sell(CASH, '2026-02-11T15:00:00Z', 'CORDOBA');
    const voided = await sell(CASH, '2026-02-12T15:00:00Z');
    await http()
      .post(`/api/sales/${voided}/void`)
      .set('Authorization', `Bearer ${owner}`)
      .send({ reason: 'Cambio de talle' })
      .expect(200);
    await sell(CASH, '2027-01-01T03:00:00Z'); // 01/01/2027 en Argentina: otro año

    const res = await get(owner, '/api/sales/monthly?year=2026').expect(200);
    expect(res.body.year).toBe(2026);
    expect((res.body.months as Month[]).map((m) => m.month)).toEqual(
      Array.from(
        { length: 12 },
        (_, i) => `2026-${String(i + 1).padStart(2, '0')}`,
      ),
    );

    expect(monthOf(res, '2026-01')).toEqual({
      month: '2026-01',
      total: 20000,
      salesCount: 2,
      averageTicket: 10000,
      changePct: 100, // contra diciembre de 2025 ($ 10.000)
      byMethod: [
        { method: 'CASH', amount: 20000 },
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

    // Febrero: mixta ($ 13.500) + Córdoba ($ 10.000); la anulada no cuenta.
    expect(monthOf(res, '2026-02')).toEqual({
      month: '2026-02',
      total: 23500,
      salesCount: 2,
      averageTicket: 11750,
      changePct: 18, // 23.500 ÷ 20.000 = +17,5% → +18
      byMethod: [
        { method: 'CASH', amount: 15000 },
        { method: 'DEBIT', amount: 0 },
        { method: 'CREDIT', amount: 8500 },
        { method: 'TRANSFER', amount: 0 },
        { method: 'QR', amount: 0 },
      ],
      cordoba: { count: 1, amount: 10000 },
      exchanges: { count: 0, collected: 0 },
      payroll: { amount: 0 },
      legacy: { garments: 0, collected: 0, unknownMethod: 0 },
      oldDebts: { count: 0, collected: 0 },
    });

    // Marzo sin ventas.
    const mar = monthOf(res, '2026-03');
    expect(mar.total).toBe(0);
    expect(mar.salesCount).toBe(0);
    expect(mar.averageTicket).toBeNull();
    expect(mar.changePct).toBe(-100);
    expect(monthOf(res, '2026-04').changePct).toBeNull();
    // Enero de 2027 no entra en 2026.
    expect(monthOf(res, '2026-12').total).toBe(0);

    // Sin costo ni % de recargo (RF-19).
    expect(JSON.stringify(res.body)).not.toMatch(/cost|surcharge/i);
  });

  it('sin year trae el año actual', async () => {
    const res = await get(owner, '/api/sales/monthly').expect(200);
    expect(res.body.year).toBe(currentYear());
    expect(res.body.months).toHaveLength(12);
  });

  it('un año que no sirve da 400 con un solo mensaje', async () => {
    for (const year of ['2025', String(currentYear() + 1), 'abc', '2026.5']) {
      const res = await get(owner, `/api/sales/monthly?year=${year}`).expect(
        400,
      );
      expect(res.body).toEqual({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: ['Elegí un año desde 2026 hasta el actual'],
      });
    }
  });

  it('un parámetro de más da 400', async () => {
    const res = await get(owner, '/api/sales/monthly?month=1').expect(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('solo la jefa: la empleada recibe 403 y sin sesión 401 (CA-14.4)', async () => {
    const res = await get(employee, '/api/sales/monthly').expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
    await http().get('/api/sales/monthly').expect(401);
  });
});

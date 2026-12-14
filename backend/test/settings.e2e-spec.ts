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

// HU-04: recargo por defecto y mínimo de stock (RF-12, RF-17; contrato S2 §3.6).
describe('Configuración del local (HU-04)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: string;
  let employee: string;
  let categoryId: number;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const asOwner = (r: request.Test) =>
    r.set('Authorization', `Bearer ${owner}`);
  const asEmployee = (r: request.Test) =>
    r.set('Authorization', `Bearer ${employee}`);

  async function login(username: string) {
    const res = await http()
      .post('/api/auth/login')
      .send({ username, password: PASSWORD });
    return res.body.accessToken as string;
  }

  beforeEach(async () => {
    await resetDatabase(prisma);
    await seedCatalog(prisma);
    await createUser(prisma, 'jefa', UserRole.OWNER);
    await createUser(prisma, 'zoe', UserRole.EMPLOYEE);
    owner = await login('jefa');
    employee = await login('zoe');
    categoryId = (await prisma.category.create({ data: { name: 'Remeras' } }))
      .id;
  });

  it('arranca con 35% y mínimo 2 (CA-04.1)', async () => {
    const res = await asOwner(http().get('/api/settings')).expect(200);
    expect(res.body).toEqual({
      defaultCardSurchargePct: 35,
      lowStockThreshold: 2,
    });
  });

  it('la jefa cambia el %: lo usan las prendas nuevas y las viejas no se recalculan (CA-04.1, RF-17)', async () => {
    const before = await asOwner(http().post('/api/products'))
      .send({ code: 'A-1', name: 'Vieja', categoryId, cashPrice: 10000 })
      .expect(201);
    expect(before.body).toMatchObject({
      cardSurchargePct: 35,
      cardPrice: 13500,
    });

    const res = await asOwner(http().patch('/api/settings'))
      .send({ defaultCardSurchargePct: 28 })
      .expect(200);
    expect(res.body).toEqual({
      defaultCardSurchargePct: 28,
      lowStockThreshold: 2,
    });

    const after = await asOwner(http().post('/api/products'))
      .send({ code: 'A-2', name: 'Nueva', categoryId, cashPrice: 10000 })
      .expect(201);
    expect(after.body).toMatchObject({
      cardSurchargePct: 28,
      cardPrice: 12800,
    });
    const old = await asOwner(
      http().get(`/api/products/${before.body.id}`),
    ).expect(200);
    expect(old.body).toMatchObject({ cardSurchargePct: 35, cardPrice: 13500 });
  });

  it('cambia el mínimo de stock, y el estado de los talles lo usa', async () => {
    const product = await asOwner(http().post('/api/products'))
      .send({
        code: 'A-1',
        name: 'Remera',
        categoryId,
        cashPrice: 10000,
        variants: [
          {
            sizeId: (await prisma.size.findFirstOrThrow()).id,
            stock: 3,
          },
        ],
      })
      .expect(201);
    expect(product.body.variants[0].status).toBe('OK');

    await asOwner(http().patch('/api/settings'))
      .send({ lowStockThreshold: 5, defaultCardSurchargePct: 27.5 })
      .expect(200);
    const res = await asOwner(
      http().get(`/api/products/${product.body.id}`),
    ).expect(200);
    expect(res.body.variants[0].status).toBe('LOW');
    expect((await asOwner(http().get('/api/settings'))).body).toEqual({
      defaultCardSurchargePct: 27.5,
      lowStockThreshold: 5,
    });
  });

  it('un cuerpo vacío no cambia nada', async () => {
    const res = await asOwner(http().patch('/api/settings'))
      .send({})
      .expect(200);
    expect(res.body).toEqual({
      defaultCardSurchargePct: 35,
      lowStockThreshold: 2,
    });
  });

  it('valida los campos (§3.6.2)', async () => {
    for (const body of [
      { defaultCardSurchargePct: -1 },
      { defaultCardSurchargePct: 201 },
      { defaultCardSurchargePct: 27.555 },
      { defaultCardSurchargePct: '30' },
      { defaultCardSurchargePct: null },
      { lowStockThreshold: -1 },
      { lowStockThreshold: 101 },
      { lowStockThreshold: 2.5 },
      { lowStockThreshold: null },
      { otro: 1 },
    ]) {
      const res = await asOwner(http().patch('/api/settings')).send(body);
      expect({ status: res.status, code: res.body.code }).toEqual({
        status: 400,
        code: 'VALIDATION_ERROR',
      });
    }
    // Los límites entran.
    await asOwner(http().patch('/api/settings'))
      .send({ defaultCardSurchargePct: 200, lowStockThreshold: 100 })
      .expect(200);
    await asOwner(http().patch('/api/settings'))
      .send({ defaultCardSurchargePct: 0, lowStockThreshold: 0 })
      .expect(200);
  });

  it('la empleada no ve ni cambia la configuración (CA-04.4, §4)', async () => {
    for (const req of [
      http().get('/api/settings'),
      http().patch('/api/settings').send({ defaultCardSurchargePct: 10 }),
    ]) {
      const res = await asEmployee(req);
      expect(res.status).toBe(403);
      expect(res.body).toEqual({
        statusCode: 403,
        code: 'FORBIDDEN',
        message: 'No tenés permiso para esta acción',
      });
    }
    expect(
      (
        await prisma.storeSettings.findUniqueOrThrow({ where: { id: 1 } })
      ).defaultCardSurchargePct.toNumber(),
    ).toBe(35);
  });
});

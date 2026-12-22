import type { INestApplication } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import request, { type Response } from 'supertest';
import type { ErrorCode } from '../src/common/api-exception.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import {
  createTestApp,
  createUser,
  PASSWORD,
  resetDatabase,
  seedCatalog,
} from './e2e-app.js';

function expectError(
  res: Response,
  status: number,
  code: ErrorCode,
  message?: string,
) {
  expect({ status: res.status, code: res.body.code }).toEqual({ status, code });
  expect(res.body.statusCode).toBe(status);
  if (message !== undefined) expect(res.body.message).toBe(message);
}

// HU-03: alta, edición y baja de prendas con talles y colores (RF-07 a RF-10, contrato S2).
describe('Prendas, talles y colores (HU-03)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: string;
  let employee: string;
  let ownerId: number;
  let remeras: number;
  let sizes: Record<string, number>;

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
    ownerId = (await createUser(prisma, 'jefa', UserRole.OWNER)).id;
    await createUser(prisma, 'zoe', UserRole.EMPLOYEE);
    owner = await login('jefa');
    employee = await login('zoe');
    remeras = (await prisma.category.create({ data: { name: 'Remeras' } })).id;
    sizes = Object.fromEntries(
      (await prisma.size.findMany()).map((s) => [s.label, s.id]),
    );
  });

  /** Espera a que haya `n` conexiones de la base trabadas esperando un lock. */
  async function waitForLockWaits(n: number) {
    for (let i = 0; i < 200; i++) {
      const [{ waiting }] = await prisma.$queryRaw<{ waiting: number }[]>`
        SELECT count(*)::int AS waiting FROM pg_stat_activity
        WHERE wait_event_type = 'Lock' AND datname = current_database()`;
      if (waiting >= n) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`No se trabaron ${n} conexiones esperando un lock`);
  }

  /** Alta mínima válida, para los casos que no prueban el alta. */
  function newProduct(extra: Record<string, unknown> = {}) {
    return asOwner(http().post('/api/products')).send({
      code: 'CB-01',
      name: 'Remera lisa',
      categoryId: remeras,
      cashPrice: 12000,
      ...extra,
    });
  }

  // --- Talles y categorías (RF-10.0, RF-07.1, RF-07.2) ---

  it('lista los talles ordenados para las dos usuarias (§3.1)', async () => {
    for (const as of [asOwner, asEmployee]) {
      const res = await as(http().get('/api/sizes')).expect(200);
      expect(res.body).toHaveLength(23);
      expect(
        res.body.slice(0, 3).map((s: { label: string }) => s.label),
      ).toEqual(['Único', 'XS', 'S']);
      expect(res.body[0]).toEqual({
        id: expect.any(Number),
        label: 'Único',
        kind: 'ONE_SIZE',
        sortOrder: 0,
      });
      expect(res.body.at(-1)).toMatchObject({
        label: 'Sin talle',
        kind: 'UNASSIGNED',
        sortOrder: 1000,
      });
    }
  });

  it('lista solo las categorías activas, por nombre (§3.2.1)', async () => {
    await prisma.category.createMany({
      data: [{ name: 'Jeans' }, { name: 'Abrigos', active: false }],
    });
    const res = await asEmployee(http().get('/api/categories')).expect(200);
    expect(res.body).toEqual([
      { id: expect.any(Number), name: 'Jeans' },
      { id: remeras, name: 'Remeras' },
    ]);
  });

  it('la jefa crea una categoría; el nombre es único sin importar mayúsculas (§3.2.2)', async () => {
    const res = await asOwner(http().post('/api/categories'))
      .send({ name: '  Vestidos ' })
      .expect(201);
    expect(res.body).toEqual({ id: expect.any(Number), name: 'Vestidos' });

    expectError(
      await asOwner(http().post('/api/categories')).send({ name: 'remeras' }),
      409,
      'CATEGORY_NAME_TAKEN',
      'Ya existe esa categoría',
    );
    for (const body of [{ name: '   ' }, { name: 'x'.repeat(41) }, {}]) {
      expectError(
        await asOwner(http().post('/api/categories')).send(body),
        400,
        'VALIDATION_ERROR',
      );
    }
  });

  // --- Alta de prenda (RF-07, CA-03.1, 03.2, 03.5 a 03.8) ---

  it('la jefa da de alta una prenda con todos sus datos y talles (CA-03.1, CA-03.5, CA-03.7)', async () => {
    const res = await newProduct({
      code: 'CB-01',
      cost: 5000,
      cashPrice: 12000,
      cardSurchargePct: 28,
      cardPrice: 15500,
      promoPrice: 10000,
      variants: [
        { sizeId: sizes['M'], color: 'Negro', stock: 3 },
        { sizeId: sizes['42'], stock: 1 },
        { sizeId: sizes['Único'], color: 'Rojo', stock: 0 },
      ],
    }).expect(201);

    expect(res.body).toEqual({
      id: expect.any(Number),
      code: 'CB-01',
      name: 'Remera lisa',
      category: { id: remeras, name: 'Remeras' },
      // HU-29 (contrato S4 §3.10.2): sin proveedor y común si no se mandan.
      supplier: null,
      cashOnly: false,
      quantityPrices: [],
      cost: 5000,
      cashPrice: 12000,
      cardPrice: 15500,
      promoPrice: 10000,
      cardSurchargePct: 28,
      active: true,
      totalStock: 4,
      variants: [
        expect.objectContaining({ color: 'Rojo', stock: 0, status: 'OUT' }),
        expect.objectContaining({ color: 'Negro', stock: 3, status: 'OK' }),
        expect.objectContaining({ color: '', stock: 1, status: 'LOW' }),
      ],
    });
    expect(res.body.variants[1]).toEqual({
      id: expect.any(Number),
      size: { id: sizes['M'], label: 'M', kind: 'LETTER', sortOrder: 12 },
      color: 'Negro',
      stock: 3,
      active: true,
      status: 'OK',
    });

    // Un INITIAL_LOAD por cada variante con stock > 0, con la usuaria (CA-03.7).
    const movements = await prisma.stockMovement.findMany({
      orderBy: { id: 'asc' },
    });
    expect(movements).toEqual([
      expect.objectContaining({
        type: 'INITIAL_LOAD',
        quantity: 3,
        stockAfter: 3,
        reason: 'Alta de la prenda',
        userId: ownerId,
      }),
      expect.objectContaining({ quantity: 1, stockAfter: 1 }),
    ]);
    const history = await prisma.productPriceHistory.findMany();
    expect(history).toHaveLength(1);
    expect(history[0].changedById).toBe(ownerId);
    expect(history[0].cost?.toNumber()).toBe(5000);
  });

  it('sin costo, promo, % ni tarjeta: costo null, 35% y tarjeta calculada sobre el efectivo (§8 #7 a #9)', async () => {
    const res = await newProduct({ cashPrice: 12345 }).expect(201);
    expect(res.body).toMatchObject({
      cost: null,
      cardSurchargePct: 35,
      cardPrice: 16670, // 16665,75 redondeado a $10
      promoPrice: null,
      totalStock: 0,
      variants: [],
    });
    const [history] = await prisma.productPriceHistory.findMany();
    expect(history.cost).toBeNull();
  });

  it('la promo la fija la jefa: puede ser mayor que el efectivo y no cambia la tarjeta (§8 #9 y #10)', async () => {
    const res = await newProduct({
      cashPrice: 10000,
      promoPrice: 15000,
    }).expect(201);
    expect(res.body).toMatchObject({ promoPrice: 15000, cardPrice: 13500 });
    for (const promoPrice of [0, -1]) {
      expectError(
        await newProduct({ code: `X${promoPrice}`, promoPrice }),
        400,
        'VALIDATION_ERROR',
      );
    }
  });

  it('el código se guarda en mayúsculas y es único sin importar mayúsculas (CA-03.2)', async () => {
    const res = await newProduct({ code: '  cb-01 ' }).expect(201);
    expect(res.body.code).toBe('CB-01');
    expectError(
      await newProduct({ code: 'Cb-01' }),
      409,
      'PRODUCT_CODE_TAKEN',
      'Ya existe una prenda con ese código',
    );
    // También al editar otra prenda.
    const other = await newProduct({ code: '7790001112223' }).expect(201);
    expectError(
      await asOwner(http().patch(`/api/products/${other.body.id}`)).send({
        code: 'cb-01',
      }),
      409,
      'PRODUCT_CODE_TAKEN',
    );
  });

  it('categoría inexistente o dada de baja, y talle inexistente', async () => {
    const abrigos = await prisma.category.create({
      data: { name: 'Abrigos', active: false },
    });
    for (const categoryId of [9999, abrigos.id]) {
      expectError(
        await newProduct({ categoryId }),
        400,
        'CATEGORY_NOT_FOUND',
        'No existe esa categoría',
      );
    }
    expectError(
      await newProduct({ variants: [{ sizeId: 9999, stock: 1 }] }),
      400,
      'SIZE_NOT_FOUND',
      'No existe ese talle',
    );
  });

  it('si algo falla, no se guarda nada: ni la prenda ni sus movimientos (RNF-08)', async () => {
    await newProduct({
      variants: [
        { sizeId: sizes['S'], stock: 2 },
        { sizeId: 9999, stock: 1 },
      ],
    }).expect(400);
    expect(await prisma.product.count()).toBe(0);
    expect(await prisma.productVariant.count()).toBe(0);
    expect(await prisma.stockMovement.count()).toBe(0);
    expect(await prisma.productPriceHistory.count()).toBe(0);
  });

  it('dos variantes iguales en el alta, aunque el color cambie en mayúsculas (CA-03.6)', async () => {
    expectError(
      await newProduct({
        variants: [
          { sizeId: sizes['S'], color: 'Rojo', stock: 1 },
          { sizeId: sizes['S'], color: ' rojo ', stock: 2 },
        ],
      }),
      400,
      'DUPLICATE_VARIANT',
      'Hay dos variantes con el mismo talle y color',
    );
  });

  it('valida los campos del alta (§3.3.3 y §8 #11)', async () => {
    for (const extra of [
      { cashPrice: '12000' }, // los montos son number
      { cashPrice: 0 },
      { cashPrice: 10.555 }, // hasta 2 decimales
      { cashPrice: 10_000_000_000 }, // más de lo que entra en la base
      { cardSurchargePct: 201 },
      { cardSurchargePct: null },
      { cost: -1 },
      { code: '   ' },
      { code: 'x'.repeat(41) },
      { name: 'x'.repeat(121) },
      { variants: [{ sizeId: sizes['S'], stock: -1 }] }, // CA-03.8
      { variants: [{ sizeId: sizes['S'], stock: 1.5 }] },
      { variants: [{ sizeId: sizes['S'], color: 'x'.repeat(31), stock: 1 }] },
      { variants: [{ sizeId: sizes['S'], stock: 1, extra: true }] },
      { extra: true },
    ]) {
      const res = await newProduct(extra);
      expectError(res, 400, 'VALIDATION_ERROR');
      expect(Array.isArray(res.body.message)).toBe(true);
    }
  });

  // --- Ver una prenda (RF-11.1, RF-19) ---

  it('la empleada ve la prenda sin costo ni % y sin las variantes dadas de baja (CA-04.4)', async () => {
    const created = await newProduct({
      cost: 5000,
      variants: [
        { sizeId: sizes['S'], stock: 0 },
        { sizeId: sizes['M'], stock: 2 },
      ],
    }).expect(201);
    const id = created.body.id;
    const sId = created.body.variants[0].id;
    await asOwner(http().delete(`/api/products/${id}/variants/${sId}`)).expect(
      204,
    );

    const res = await asEmployee(http().get(`/api/products/${id}`)).expect(200);
    expect(Object.keys(res.body)).not.toContain('cost');
    expect(Object.keys(res.body)).not.toContain('cardSurchargePct');
    expect(res.body.variants).toHaveLength(1);

    const asJefa = await asOwner(http().get(`/api/products/${id}`)).expect(200);
    expect(asJefa.body).toMatchObject({ cost: 5000, cardSurchargePct: 35 });
    expect(asJefa.body.variants).toHaveLength(2);
  });

  it('una prenda que no existe da PRODUCT_NOT_FOUND', async () => {
    expectError(
      await asOwner(http().get('/api/products/9999')),
      404,
      'PRODUCT_NOT_FOUND',
      'No existe esa prenda',
    );
  });

  // --- Edición (RF-08, CA-03.3) ---

  it('editar datos que no son precios no agrega historial ni toca variantes (CA-03.3)', async () => {
    const jeans = await prisma.category.create({ data: { name: 'Jeans' } });
    const created = await newProduct({
      variants: [{ sizeId: sizes['S'], stock: 4 }],
    }).expect(201);
    const res = await asOwner(http().patch(`/api/products/${created.body.id}`))
      .send({ name: 'Remera estampada', categoryId: jeans.id, code: 'cb-02' })
      .expect(200);
    expect(res.body).toMatchObject({
      name: 'Remera estampada',
      code: 'CB-02',
      category: { id: jeans.id, name: 'Jeans' },
      totalStock: 4,
    });
    expect(await prisma.productPriceHistory.count()).toBe(1);
    // Variantes y stock no se cambian por acá (§3.3.4).
    expectError(
      await asOwner(http().patch(`/api/products/${created.body.id}`)).send({
        variants: [],
      }),
      400,
      'VALIDATION_ERROR',
    );
  });

  it('cambiar el efectivo o el % recalcula la tarjeta; solo la promo no (§8 #8 y #9)', async () => {
    const created = await newProduct({
      cashPrice: 10000,
      cardSurchargePct: 28,
    }).expect(201);
    const id = created.body.id;
    expect(created.body.cardPrice).toBe(12800);
    const patch = (body: Record<string, unknown>) =>
      asOwner(http().patch(`/api/products/${id}`))
        .send(body)
        .expect(200);

    expect((await patch({ cashPrice: 20000 })).body.cardPrice).toBe(25600); // con su 28%
    expect((await patch({ cardSurchargePct: 35 })).body.cardPrice).toBe(27000);
    const promo = await patch({ promoPrice: 15000 });
    expect(promo.body).toMatchObject({ promoPrice: 15000, cardPrice: 27000 });
    expect((await patch({ cardPrice: 26990 })).body.cardPrice).toBe(26990); // a mano
    expect((await patch({ promoPrice: null })).body.promoPrice).toBeNull();

    // Alta + 5 cambios de precio = 6 filas, la última con quién la hizo.
    const history = await prisma.productPriceHistory.findMany({
      orderBy: { id: 'asc' },
    });
    expect(history).toHaveLength(6);
    expect(history.map((h) => h.cardPrice?.toNumber())).toEqual([
      12800, 25600, 27000, 27000, 26990, 26990,
    ]);
    // Mandar los mismos precios no agrega fila.
    await patch({ cashPrice: 20000, cardSurchargePct: 35 });
    expect(await prisma.productPriceHistory.count()).toBe(6);
  });

  it('cost: null borra el costo y queda en el historial (§3.3.4)', async () => {
    const created = await newProduct({ cost: 5000 }).expect(201);
    const res = await asOwner(http().patch(`/api/products/${created.body.id}`))
      .send({ cost: null })
      .expect(200);
    expect(res.body.cost).toBeNull();
    expect(await prisma.productPriceHistory.count()).toBe(2);
  });

  it('editar una prenda que no existe o con una categoría que no existe', async () => {
    expectError(
      await asOwner(http().patch('/api/products/9999')).send({ name: 'X' }),
      404,
      'PRODUCT_NOT_FOUND',
    );
    const created = await newProduct().expect(201);
    expectError(
      await asOwner(http().patch(`/api/products/${created.body.id}`)).send({
        categoryId: 9999,
      }),
      400,
      'CATEGORY_NOT_FOUND',
    );
  });

  // --- Baja y reactivación (RF-09, CA-03.4) ---

  it('la baja es lógica, la empleada deja de verla y la jefa la reactiva (CA-03.4)', async () => {
    const created = await newProduct({
      variants: [{ sizeId: sizes['S'], stock: 3 }],
    }).expect(201);
    const id = created.body.id;

    await asOwner(http().delete(`/api/products/${id}`)).expect(204);
    await asOwner(http().delete(`/api/products/${id}`)).expect(204); // ya estaba
    expectError(
      await asEmployee(http().get(`/api/products/${id}`)),
      404,
      'PRODUCT_NOT_FOUND',
    );
    const asJefa = await asOwner(http().get(`/api/products/${id}`)).expect(200);
    expect(asJefa.body).toMatchObject({ active: false, totalStock: 3 });
    // No toca variantes, stock ni historial.
    expect(await prisma.productVariant.count({ where: { active: true } })).toBe(
      1,
    );
    expect(await prisma.stockMovement.count()).toBe(1);
    expect(await prisma.productPriceHistory.count()).toBe(1);

    const res = await asOwner(
      http().post(`/api/products/${id}/reactivate`),
    ).expect(200);
    expect(res.body).toMatchObject({ active: true, cost: null });
    await asEmployee(http().get(`/api/products/${id}`)).expect(200);
  });

  it('dar de baja o reactivar una prenda que no existe da PRODUCT_NOT_FOUND', async () => {
    expectError(
      await asOwner(http().delete('/api/products/9999')),
      404,
      'PRODUCT_NOT_FOUND',
    );
    expectError(
      await asOwner(http().post('/api/products/9999/reactivate')),
      404,
      'PRODUCT_NOT_FOUND',
    );
  });

  // --- Variantes (RF-10.1, RF-10.2) ---

  it('agrega un talle y color con su stock inicial y su movimiento (CA-03.5, CA-03.7)', async () => {
    const created = await newProduct().expect(201);
    const id = created.body.id;
    const res = await asOwner(http().post(`/api/products/${id}/variants`))
      .send({ sizeId: sizes['XL'], color: ' Azul ', stock: 5 })
      .expect(201);
    expect(res.body).toEqual({
      id: expect.any(Number),
      size: { id: sizes['XL'], label: 'XL', kind: 'LETTER', sortOrder: 14 },
      color: 'Azul',
      stock: 5,
      active: true,
      status: 'OK',
    });
    expect(await prisma.stockMovement.findFirst()).toMatchObject({
      variantId: res.body.id,
      type: 'INITIAL_LOAD',
      quantity: 5,
      stockAfter: 5,
      reason: 'Alta de la variante',
      userId: ownerId,
    });

    // Con stock 0 no hay movimiento.
    await asOwner(http().post(`/api/products/${id}/variants`))
      .send({ sizeId: sizes['XS'], stock: 0 })
      .expect(201);
    expect(await prisma.stockMovement.count()).toBe(1);
  });

  it('no deja dos variantes activas iguales, aunque cambien las mayúsculas (CA-03.6)', async () => {
    const created = await newProduct({
      variants: [{ sizeId: sizes['S'], color: 'Rojo', stock: 1 }],
    }).expect(201);
    expectError(
      await asOwner(
        http().post(`/api/products/${created.body.id}/variants`),
      ).send({ sizeId: sizes['S'], color: 'ROJO', stock: 2 }),
      409,
      'VARIANT_EXISTS',
      'Esa prenda ya tiene ese talle y color',
    );
  });

  it('dos altas simultáneas de "Rojo" y "rojo" dejan una sola variante (§8 #6)', async () => {
    const created = await newProduct().expect(201);
    const id = created.body.id;
    const add = (color: string) =>
      asOwner(http().post(`/api/products/${id}/variants`)).send({
        sizeId: sizes['S'],
        color,
        stock: 1,
      });

    // Se traba la prenda desde afuera para que los dos pedidos se crucen siempre.
    let pending!: Promise<Response[]>;
    await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM products WHERE id = ${id} FOR UPDATE`;
        pending = Promise.all([add('Rojo'), add('rojo')]);
        await waitForLockWaits(2);
      },
      { timeout: 20_000 },
    );
    const statuses = (await pending).map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409]);
    expect(
      await prisma.productVariant.count({ where: { productId: id } }),
    ).toBe(1);
  });

  it('una variante con stock no se da de baja; con stock 0 sí, y se reactiva al volver a crearla (§8 #5 y #17)', async () => {
    const created = await newProduct({
      variants: [
        { sizeId: sizes['S'], color: 'Rojo', stock: 2 },
        { sizeId: sizes['M'], color: 'Rojo', stock: 0 },
      ],
    }).expect(201);
    const id = created.body.id;
    const [withStock, empty] = created.body.variants;

    expectError(
      await asOwner(
        http().delete(`/api/products/${id}/variants/${withStock.id}`),
      ),
      400,
      'VARIANT_HAS_STOCK',
      'Para dar de baja la variante, su stock tiene que estar en 0',
    );
    await asOwner(
      http().delete(`/api/products/${id}/variants/${empty.id}`),
    ).expect(204);

    const res = await asOwner(http().post(`/api/products/${id}/variants`))
      .send({ sizeId: sizes['M'], color: 'rojo', stock: 4 })
      .expect(201);
    expect(res.body).toMatchObject({
      id: empty.id, // la misma variante
      color: 'Rojo', // conserva el texto original
      stock: 4,
      active: true,
    });
    expect(
      await prisma.stockMovement.findFirst({ where: { variantId: empty.id } }),
    ).toMatchObject({
      type: 'INITIAL_LOAD',
      quantity: 4,
      stockAfter: 4,
      reason: 'Reactivación de la variante',
    });
  });

  it('se puede agregar un talle a una prenda dada de baja', async () => {
    const created = await newProduct().expect(201);
    await asOwner(http().delete(`/api/products/${created.body.id}`)).expect(
      204,
    );
    await asOwner(http().post(`/api/products/${created.body.id}/variants`))
      .send({ sizeId: sizes['S'], stock: 1 })
      .expect(201);
  });

  it('errores de variantes: prenda, talle y variante inexistentes, o de otra prenda', async () => {
    const a = await newProduct({
      variants: [{ sizeId: sizes['S'], stock: 0 }],
    }).expect(201);
    const b = await newProduct({ code: 'CB-02' }).expect(201);

    expectError(
      await asOwner(http().post('/api/products/9999/variants')).send({
        sizeId: sizes['S'],
        stock: 1,
      }),
      404,
      'PRODUCT_NOT_FOUND',
    );
    expectError(
      await asOwner(http().post(`/api/products/${a.body.id}/variants`)).send({
        sizeId: 9999,
        stock: 1,
      }),
      400,
      'SIZE_NOT_FOUND',
    );
    for (const path of [
      `/api/products/${b.body.id}/variants/${a.body.variants[0].id}`,
      `/api/products/${a.body.id}/variants/9999`,
    ]) {
      expectError(
        await asOwner(http().delete(path)),
        404,
        'VARIANT_NOT_FOUND',
        'No existe esa variante',
      );
    }
    expectError(
      await asOwner(http().post(`/api/products/${a.body.id}/variants`)).send({
        sizeId: sizes['S'],
        stock: -1,
      }),
      400,
      'VALIDATION_ERROR',
    );
  });

  // --- Historial de precios (HU-04: RF-20, CA-04.5, CA-04.6) ---

  it('el historial trae cada cambio de precios, la más nueva primero, con quién y cuándo (CA-04.5)', async () => {
    const created = await newProduct({ cost: 5000, cashPrice: 10000 }).expect(
      201,
    );
    const id = created.body.id;
    await asOwner(http().patch(`/api/products/${id}`))
      .send({ cashPrice: 12000 })
      .expect(200);
    await asOwner(http().patch(`/api/products/${id}`))
      .send({ promoPrice: 9000, cost: null })
      .expect(200);
    // Cambiar solo el nombre no agrega fila.
    await asOwner(http().patch(`/api/products/${id}`))
      .send({ name: 'Otro nombre' })
      .expect(200);

    const res = await asOwner(
      http().get(`/api/products/${id}/price-history`),
    ).expect(200);
    expect(res.body).toEqual([
      {
        cost: null,
        cashPrice: 12000,
        cardPrice: 16200,
        promoPrice: 9000,
        cardSurchargePct: 35,
        quantityPrices: [],
        changedBy: { id: ownerId, name: 'jefa' },
        changedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/),
      },
      expect.objectContaining({
        cost: 5000,
        cashPrice: 12000,
        promoPrice: null,
      }),
      expect.objectContaining({
        cost: 5000,
        cashPrice: 10000,
        cardPrice: 13500,
      }),
    ]);
  });

  it('cambiar un precio no borra el anterior (CA-04.6) y el historial se ve aunque la prenda esté dada de baja', async () => {
    const created = await newProduct({ cashPrice: 10000 }).expect(201);
    const id = created.body.id;
    await asOwner(http().patch(`/api/products/${id}`))
      .send({ cashPrice: 15000 })
      .expect(200);
    await asOwner(http().delete(`/api/products/${id}`)).expect(204);
    const res = await asOwner(
      http().get(`/api/products/${id}/price-history`),
    ).expect(200);
    expect(res.body.map((r: { cashPrice: number }) => r.cashPrice)).toEqual([
      15000, 10000,
    ]);
  });

  it('historial de una prenda que no existe: PRODUCT_NOT_FOUND; de la empleada: 403 (CA-04.4)', async () => {
    expectError(
      await asOwner(http().get('/api/products/9999/price-history')),
      404,
      'PRODUCT_NOT_FOUND',
      'No existe esa prenda',
    );
    const created = await newProduct().expect(201);
    expectError(
      await asEmployee(
        http().get(`/api/products/${created.body.id}/price-history`),
      ),
      403,
      'FORBIDDEN',
      'No tenés permiso para esta acción',
    );
  });

  // --- Permisos (CA-03.9) ---

  it('la empleada no puede crear, editar ni dar de baja prendas, talles ni categorías (CA-03.9)', async () => {
    const created = await newProduct({
      variants: [{ sizeId: sizes['S'], stock: 0 }],
    }).expect(201);
    const id = created.body.id;
    const variantId = created.body.variants[0].id;
    for (const req of [
      http().post('/api/categories').send({ name: 'Nueva' }),
      http().post('/api/products').send({}),
      http().patch(`/api/products/${id}`).send({ name: 'X' }),
      http().delete(`/api/products/${id}`),
      http().post(`/api/products/${id}/reactivate`),
      http()
        .post(`/api/products/${id}/variants`)
        .send({ sizeId: sizes['M'], stock: 1 }),
      http().delete(`/api/products/${id}/variants/${variantId}`),
    ]) {
      expectError(
        await asEmployee(req),
        403,
        'FORBIDDEN',
        'No tenés permiso para esta acción',
      );
    }
    expect(
      await prisma.product.findUniqueOrThrow({ where: { id } }),
    ).toMatchObject({ name: 'Remera lisa', active: true });
  });
});

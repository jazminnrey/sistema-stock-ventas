import type { INestApplication } from '@nestjs/common';
import { StockMovementType, UserRole } from '@prisma/client';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import {
  createTestApp,
  createUser,
  PASSWORD,
  resetDatabase,
  seedCatalog,
} from './e2e-app.js';

// HU-12: ingresos y ajustes de stock y su historial (RF-13, RF-14; contrato S4 §3.1 y §3.2).
describe('Movimientos de stock (HU-12)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: string;
  let employee: string;
  let ownerId: number;
  let sizes: Record<string, number>;
  let category: number;
  let remeraId: number;
  /** Variantes por nombre corto. */
  let v: Record<string, number>;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const move = (token: string, body: object) =>
    http()
      .post('/api/stock-movements')
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const history = (token: string, query = '') =>
    http()
      .get(`/api/stock-movements${query}`)
      .set('Authorization', `Bearer ${token}`);

  async function login(username: string) {
    const res = await http()
      .post('/api/auth/login')
      .send({ username, password: PASSWORD });
    return res.body.accessToken as string;
  }

  /** Prenda con sus variantes, directo en la base (datos ficticios). Devuelve la prenda y sus variantes. */
  async function product(
    code: string,
    name: string,
    variants: {
      size: string;
      color?: string;
      stock: number;
      active?: boolean;
    }[],
    active = true,
  ) {
    const created = await prisma.product.create({
      data: {
        code,
        name,
        categoryId: category,
        cost: 5000,
        cashPrice: 10000,
        cardPrice: 13500,
        cardSurchargePct: 35,
        active,
        variants: {
          create: variants.map((x) => ({
            sizeId: sizes[x.size],
            color: x.color ?? '',
            stock: x.stock,
            active: x.active ?? true,
          })),
        },
      },
      include: { variants: { orderBy: { id: 'asc' } } },
    });
    return { id: created.id, variants: created.variants.map((x) => x.id) };
  }

  const stockOf = async (id: number) =>
    (await prisma.productVariant.findUniqueOrThrow({ where: { id } })).stock;

  async function nothingChanged() {
    expect(await prisma.stockMovement.count()).toBe(0);
    expect(await stockOf(v.mNegro)).toBe(2);
    expect(await stockOf(v.lNegro)).toBe(0);
  }

  beforeEach(async () => {
    await resetDatabase(prisma);
    await seedCatalog(prisma);
    ownerId = (await createUser(prisma, 'jefa', UserRole.OWNER)).id;
    await createUser(prisma, 'zoe', UserRole.EMPLOYEE);
    owner = await login('jefa');
    employee = await login('zoe');
    sizes = Object.fromEntries(
      (await prisma.size.findMany()).map((s) => [s.label, s.id]),
    );
    category = (await prisma.category.create({ data: { name: 'Remeras' } })).id;

    const remera = await product('RB-01', 'Remera básica', [
      { size: 'M', color: 'Negro', stock: 2 },
      { size: 'L', color: 'Negro', stock: 0 },
      { size: 'S', color: 'Blanco', stock: 5, active: false },
    ]);
    remeraId = remera.id;
    const [mNegro, lNegro, sBlanco] = remera.variants;
    const top = await product('T-01', 'Top', [{ size: 'Único', stock: 4 }]);
    const viejo = await product(
      'V-01',
      'Vestido viejo',
      [{ size: 'S', stock: 7 }],
      false,
    );
    v = {
      mNegro,
      lNegro,
      sBlanco,
      top: top.variants[0],
      viejo: viejo.variants[0],
    };
  });

  describe('POST /stock-movements', () => {
    it('ingreso de dos talles: suben los dos y responde un movimiento por línea, en orden (CA-12.1, CA-12.4)', async () => {
      const res = await move(owner, {
        type: 'RESTOCK',
        reason: '  Compra a proveedor ',
        items: [
          { variantId: v.lNegro, quantity: 4 },
          { variantId: v.mNegro, quantity: 3 },
        ],
      }).expect(201);

      expect(await stockOf(v.mNegro)).toBe(5);
      expect(await stockOf(v.lNegro)).toBe(4);
      expect(res.body).toHaveLength(2);
      expect(res.body[0]).toEqual({
        id: expect.any(Number),
        type: 'RESTOCK',
        quantity: 4,
        stockAfter: 4,
        reason: 'Compra a proveedor',
        user: { id: ownerId, name: 'jefa' },
        product: { id: remeraId, code: 'RB-01', name: 'Remera básica' },
        variant: {
          id: v.lNegro,
          size: { id: sizes.L, label: 'L' },
          color: 'Negro',
        },
        sale: null,
        exchange: null,
        createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/),
      });
      expect(res.body[1]).toMatchObject({
        variant: { id: v.mNegro },
        quantity: 3,
        stockAfter: 5,
      });

      // En la base: con usuaria, motivo y stock resultante (RF-14).
      const saved = await prisma.stockMovement.findMany({
        orderBy: { id: 'asc' },
      });
      expect(saved).toEqual([
        expect.objectContaining({
          variantId: v.lNegro,
          type: StockMovementType.RESTOCK,
          quantity: 4,
          stockAfter: 4,
          reason: 'Compra a proveedor',
          userId: ownerId,
          saleId: null,
        }),
        expect.objectContaining({
          variantId: v.mNegro,
          quantity: 3,
          stockAfter: 5,
        }),
      ]);
    });

    it('ajuste que resta y ajuste que suma (CA-12.2)', async () => {
      const resta = await move(owner, {
        type: 'ADJUSTMENT',
        reason: 'Conteo del sábado',
        items: [{ variantId: v.mNegro, quantity: -1 }],
      }).expect(201);
      expect(resta.body[0]).toMatchObject({
        type: 'ADJUSTMENT',
        quantity: -1,
        stockAfter: 1,
      });
      expect(await stockOf(v.mNegro)).toBe(1);

      await move(owner, {
        type: 'ADJUSTMENT',
        reason: 'Apareció en el depósito',
        items: [{ variantId: v.mNegro, quantity: 2 }],
      }).expect(201);
      expect(await stockOf(v.mNegro)).toBe(3);
    });

    it('ajuste que deja el stock en 0 sí se puede', async () => {
      await move(owner, {
        type: 'ADJUSTMENT',
        reason: 'Prenda con falla',
        items: [{ variantId: v.mNegro, quantity: -2 }],
      }).expect(201);
      expect(await stockOf(v.mNegro)).toBe(0);
    });

    it('retiro de la jefa: baja el stock, queda en el historial y no crea venta ni movimiento de caja', async () => {
      const res = await move(owner, {
        type: 'OWNER_WITHDRAWAL',
        reason: 'Se la llevó sin pagar',
        items: [{ variantId: v.mNegro, quantity: -1 }],
      }).expect(201);
      expect(res.body[0]).toMatchObject({
        type: 'OWNER_WITHDRAWAL',
        quantity: -1,
        stockAfter: 1,
        reason: 'Se la llevó sin pagar',
        user: { id: ownerId, name: 'jefa' },
        sale: null,
      });
      expect(await stockOf(v.mNegro)).toBe(1);
      expect(await prisma.sale.count()).toBe(0);
      expect(await prisma.cashMovement.count()).toBe(0);

      const list = await history(owner, '?type=OWNER_WITHDRAWAL').expect(200);
      expect(list.body.total).toBe(1);
    });

    it('retiro de más de lo que hay: 409 y no guarda nada', async () => {
      const res = await move(owner, {
        type: 'OWNER_WITHDRAWAL',
        reason: 'x',
        items: [{ variantId: v.mNegro, quantity: -3 }],
      }).expect(409);
      expect(res.body.code).toBe('INSUFFICIENT_STOCK');
      await nothingChanged();
    });

    it('la empleada no puede hacer un retiro: 403', async () => {
      await move(employee, {
        type: 'OWNER_WITHDRAWAL',
        reason: 'x',
        items: [{ variantId: v.mNegro, quantity: -1 }],
      }).expect(403);
      await nothingChanged();
    });

    it('ajuste que dejaría negativo: 409 y no guarda nada, tampoco la otra línea (CA-12.3)', async () => {
      const res = await move(owner, {
        type: 'ADJUSTMENT',
        reason: 'Conteo',
        items: [
          { variantId: v.lNegro, quantity: 1 },
          { variantId: v.mNegro, quantity: -3 },
        ],
      }).expect(409);
      expect(res.body).toEqual({
        statusCode: 409,
        code: 'INSUFFICIENT_STOCK',
        message: 'No alcanza el stock de Remera básica talle M Negro: quedan 2',
      });
      await nothingChanged();
    });

    it.each([
      ['dada de baja', () => v.sBlanco],
      ['de una prenda dada de baja', () => v.viejo],
      ['inexistente', () => 999999],
    ])('variante %s: 400 VARIANT_NOT_AVAILABLE (CA-12.7)', async (_, id) => {
      const res = await move(owner, {
        type: 'RESTOCK',
        reason: 'Compra a proveedor',
        items: [
          { variantId: v.mNegro, quantity: 1 },
          { variantId: id(), quantity: 1 },
        ],
      }).expect(400);
      expect(res.body).toEqual({
        statusCode: 400,
        code: 'VARIANT_NOT_AVAILABLE',
        message: 'Esa prenda o talle ya no está disponible',
      });
      await nothingChanged();
    });

    it('la misma variante en dos líneas: 400 DUPLICATE_ITEM', async () => {
      const res = await move(owner, {
        type: 'RESTOCK',
        reason: 'Compra a proveedor',
        items: [
          { variantId: v.mNegro, quantity: 1 },
          { variantId: v.mNegro, quantity: 2 },
        ],
      }).expect(400);
      expect(res.body).toEqual({
        statusCode: 400,
        code: 'DUPLICATE_ITEM',
        message: 'Esa prenda y talle ya están en la lista',
      });
      await nothingChanged();
    });

    it.each([
      [
        'sin motivo',
        {
          type: 'RESTOCK',
          reason: '  ',
          items: [{ variantId: 1, quantity: 1 }],
        },
        'Escribí el motivo',
      ],
      [
        'tipo de venta',
        { type: 'SALE', reason: 'x', items: [{ variantId: 1, quantity: 1 }] },
        'El movimiento tiene que ser un ingreso, un ajuste o un retiro',
      ],
      [
        'ingreso negativo',
        {
          type: 'RESTOCK',
          reason: 'x',
          items: [{ variantId: 1, quantity: -1 }],
        },
        'La cantidad tiene que ser un entero de 1 a 999',
      ],
      [
        'ajuste en 0',
        {
          type: 'ADJUSTMENT',
          reason: 'x',
          items: [{ variantId: 1, quantity: 0 }],
        },
        'La cantidad del ajuste tiene que ser un entero de −999 a 999, distinto de 0',
      ],
      [
        'retiro que suma',
        {
          type: 'OWNER_WITHDRAWAL',
          reason: 'x',
          items: [{ variantId: 1, quantity: 1 }],
        },
        'La cantidad del retiro tiene que ser un entero de −999 a −1',
      ],
      [
        'sin líneas',
        { type: 'RESTOCK', reason: 'x', items: [] },
        'Agregá al menos una prenda',
      ],
    ])('%s: 400 VALIDATION_ERROR', async (_, body, message) => {
      const res = await move(owner, body).expect(400);
      expect(res.body).toEqual({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: [message],
      });
      await nothingChanged();
    });

    it('un campo de más: 400 VALIDATION_ERROR', async () => {
      const res = await move(owner, {
        type: 'RESTOCK',
        reason: 'x',
        userId: 5,
        items: [{ variantId: v.mNegro, quantity: 1 }],
      }).expect(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      await nothingChanged();
    });

    it('la empleada no carga: 403 FORBIDDEN y no cambia nada (CA-12.6)', async () => {
      const res = await move(employee, {
        type: 'RESTOCK',
        reason: 'Compra a proveedor',
        items: [{ variantId: v.mNegro, quantity: 1 }],
      }).expect(403);
      expect(res.body.code).toBe('FORBIDDEN');
      await nothingChanged();
    });

    it('sin sesión: 401', async () => {
      await http()
        .post('/api/stock-movements')
        .send({
          type: 'RESTOCK',
          reason: 'x',
          items: [{ variantId: v.mNegro, quantity: 1 }],
        })
        .expect(401);
      await nothingChanged();
    });
  });

  describe('GET /stock-movements', () => {
    /** Un ingreso, un ajuste, una venta del local y una de Córdoba (con la API, como en la app). */
    async function someMovements() {
      await move(owner, {
        type: 'RESTOCK',
        reason: 'Compra a proveedor',
        items: [{ variantId: v.lNegro, quantity: 3 }],
      }).expect(201);
      await move(owner, {
        type: 'ADJUSTMENT',
        reason: 'Conteo',
        items: [{ variantId: v.top, quantity: -1 }],
      }).expect(201);
      const sell = (channel: string, variantId: number) =>
        http()
          .post('/api/sales')
          .set('Authorization', `Bearer ${employee}`)
          .send({
            items: [{ variantId, quantity: 1 }],
            payments: [{ method: 'CASH', amount: 10000 }],
            channel,
          })
          .expect(201);
      const store = await sell('STORE', v.mNegro);
      const cordoba = await sell('CORDOBA', v.lNegro);
      return {
        storeSale: store.body.id as number,
        cordobaSale: cordoba.body.id as number,
      };
    }

    it('jefa y empleada ven todo, el más nuevo primero, sin costo ni recargo (CA-12.5, CA-12.8)', async () => {
      const { storeSale, cordobaSale } = await someMovements();
      for (const token of [owner, employee]) {
        const res = await history(token).expect(200);
        expect(res.body).toMatchObject({ total: 4, page: 1, pageSize: 50 });
        expect(res.body.items.map((m: { type: string }) => m.type)).toEqual([
          'SALE',
          'SALE',
          'ADJUSTMENT',
          'RESTOCK',
        ]);
        expect(res.body.items[0].sale).toEqual({
          id: cordobaSale,
          channel: 'CORDOBA',
        });
        expect(res.body.items[1].sale).toEqual({
          id: storeSale,
          channel: 'STORE',
        });
        for (const item of res.body.items) {
          expect(Object.keys(item).sort()).toEqual(
            [
              'createdAt',
              'exchange',
              'id',
              'product',
              'quantity',
              'reason',
              'sale',
              'stockAfter',
              'type',
              'user',
              'variant',
            ].sort(),
          );
          expect(Object.keys(item.product).sort()).toEqual([
            'code',
            'id',
            'name',
          ]);
          expect(JSON.stringify(item)).not.toMatch(/cost|Surcharge|Price/i);
        }
      }
    });

    it('filtros: prenda, variante, tipo y canal', async () => {
      await someMovements();
      const types = async (query: string) =>
        (await history(employee, query).expect(200)).body.items.map(
          (m: { type: string; variant: { id: number } }) =>
            `${m.type}:${m.variant.id}`,
        );

      expect(await types(`?productId=${remeraId}`)).toEqual([
        `SALE:${v.lNegro}`,
        `SALE:${v.mNegro}`,
        `RESTOCK:${v.lNegro}`,
      ]);
      expect(await types(`?variantId=${v.lNegro}`)).toEqual([
        `SALE:${v.lNegro}`,
        `RESTOCK:${v.lNegro}`,
      ]);
      expect(await types('?type=ADJUSTMENT')).toEqual([`ADJUSTMENT:${v.top}`]);
      expect(await types('?channel=CORDOBA')).toEqual([`SALE:${v.lNegro}`]);
      expect(await types('?channel=STORE')).toEqual([`SALE:${v.mNegro}`]);
      expect(await types('?type=RESTOCK&channel=STORE')).toEqual([]);
    });

    it('fechas: desde y hasta inclusive, en hora de Argentina', async () => {
      // Directo en la base, con fechas fijas: 17/12 23:30 y 18/12 00:30 en Argentina.
      await prisma.stockMovement.createMany({
        data: [
          {
            variantId: v.mNegro,
            type: StockMovementType.ADJUSTMENT,
            quantity: 1,
            stockAfter: 3,
            reason: 'a',
            userId: ownerId,
            createdAt: new Date('2026-12-18T02:30:00Z'),
          },
          {
            variantId: v.mNegro,
            type: StockMovementType.ADJUSTMENT,
            quantity: 1,
            stockAfter: 4,
            reason: 'b',
            userId: ownerId,
            createdAt: new Date('2026-12-18T03:30:00Z'),
          },
        ],
      });
      const reasons = async (query: string) =>
        (await history(owner, query).expect(200)).body.items.map(
          (m: { reason: string }) => m.reason,
        );
      expect(await reasons('?from=2026-12-17&to=2026-12-17')).toEqual(['a']);
      expect(await reasons('?from=2026-12-18')).toEqual(['b']);
      expect(await reasons('?to=2026-12-18')).toEqual(['b', 'a']);
    });

    it('desde posterior a hasta: 400 VALIDATION_ERROR', async () => {
      const res = await history(owner, '?from=2026-12-18&to=2026-12-17').expect(
        400,
      );
      expect(res.body).toEqual({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: ['La fecha desde no puede ser posterior a la fecha hasta'],
      });
    });

    it('incluye los movimientos de variantes y prendas dadas de baja (§8 #6)', async () => {
      await move(owner, {
        type: 'RESTOCK',
        reason: 'Compra a proveedor',
        items: [{ variantId: v.mNegro, quantity: 1 }],
      }).expect(201);
      await prisma.product.update({
        where: { id: remeraId },
        data: { active: false },
      });
      const res = await history(employee, `?productId=${remeraId}`).expect(200);
      expect(res.body.total).toBe(1);
    });

    it('un id que no existe trae la página vacía', async () => {
      await someMovements();
      const res = await history(owner, '?productId=999999').expect(200);
      expect(res.body).toEqual({ items: [], total: 0, page: 1, pageSize: 50 });
    });

    it('paginado', async () => {
      await someMovements();
      const res = await history(owner, '?page=2&pageSize=3').expect(200);
      expect(res.body).toMatchObject({ total: 4, page: 2, pageSize: 3 });
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0].type).toBe('RESTOCK');
    });

    it('sin sesión: 401', async () => {
      await http().get('/api/stock-movements').expect(401);
    });
  });
});

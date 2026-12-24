import type { INestApplication } from '@nestjs/common';
import { SaleStatus, UserRole } from '@prisma/client';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import {
  createTestApp,
  createUser,
  PASSWORD,
  resetDatabase,
  seedCatalog,
} from './e2e-app.js';

// HU-07: registrar una venta que descuenta el stock (RF-20 a RF-22; contrato S3 §3.2 a §3.4).
describe('Ventas (HU-07)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: string;
  let employee: string;
  let ownerId: number;
  let employeeId: number;
  let sizes: Record<string, number>;
  let category: number;
  /** Variantes por nombre corto. */
  let v: Record<string, number>;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const sell = (token: string, body: object) =>
    http()
      .post('/api/sales')
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const get = (token: string, path: string) =>
    http().get(path).set('Authorization', `Bearer ${token}`);
  const cash = (amount: number) => [{ method: 'CASH', amount }];

  async function login(username: string) {
    const res = await http()
      .post('/api/auth/login')
      .send({ username, password: PASSWORD });
    return res.body.accessToken as string;
  }

  /** Prenda con sus variantes, directo en la base (datos ficticios). Devuelve los ids de las variantes. */
  async function product(
    code: string,
    name: string,
    prices: { cash: number; card?: number; promo?: number },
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
        cashPrice: prices.cash,
        cardPrice: prices.card ?? prices.cash * 1.35,
        promoPrice: prices.promo ?? null,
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
    return created.variants.map((x) => x.id);
  }

  async function nothingSaved() {
    expect(await prisma.sale.count()).toBe(0);
    expect(await prisma.saleItem.count()).toBe(0);
    expect(await prisma.salePayment.count()).toBe(0);
    expect(await prisma.stockMovement.count()).toBe(0);
  }

  const stockOf = async (id: number) =>
    (await prisma.productVariant.findUniqueOrThrow({ where: { id } })).stock;

  beforeEach(async () => {
    await resetDatabase(prisma);
    await seedCatalog(prisma);
    ownerId = (await createUser(prisma, 'jefa', UserRole.OWNER)).id;
    employeeId = (await createUser(prisma, 'zoe', UserRole.EMPLOYEE)).id;
    owner = await login('jefa');
    employee = await login('zoe');
    sizes = Object.fromEntries(
      (await prisma.size.findMany()).map((s) => [s.label, s.id]),
    );
    category = (await prisma.category.create({ data: { name: 'Remeras' } })).id;

    const [sNegro, mNegro, lRojo] = await product(
      'R-02',
      'Remera lisa',
      { cash: 10000, card: 13500 },
      [
        { size: 'S', color: 'Negro', stock: 3 },
        { size: 'M', color: 'Negro', stock: 1 },
        { size: 'L', color: 'Rojo', stock: 0, active: false },
      ],
    );
    const [top] = await product(
      'T-01',
      'Top promo',
      { cash: 9000, card: 12150, promo: 8000 },
      [{ size: 'Único', stock: 5 }],
    );
    const [viejo] = await product(
      'V-01',
      'Vestido viejo',
      { cash: 20000 },
      [{ size: 'S', stock: 7 }],
      false,
    );
    v = { sNegro, mNegro, lRojo, top, viejo };
  });

  describe('POST /sales/preview', () => {
    const preview = (token: string, body: object) =>
      http()
        .post('/api/sales/preview')
        .set('Authorization', `Bearer ${token}`)
        .send(body);

    it('calcula precios, total y stock de cada línea sin guardar nada, para las dos (§3.1)', async () => {
      for (const token of [owner, employee]) {
        const res = await preview(token, {
          items: [
            { variantId: v.sNegro, quantity: 2 },
            { variantId: v.top, quantity: 1 },
          ],
          priceList: 'CASH',
        }).expect(200);
        expect(res.body).toEqual({
          priceList: 'CASH',
          items: [
            {
              variantId: v.sNegro,
              product: {
                id: expect.any(Number),
                code: 'R-02',
                name: 'Remera lisa',
              },
              size: { id: sizes.S, label: 'S' },
              color: 'Negro',
              quantity: 2,
              unitPrice: 10000,
              lineTotal: 20000,
              available: 3,
            },
            {
              variantId: v.top,
              product: {
                id: expect.any(Number),
                code: 'T-01',
                name: 'Top promo',
              },
              size: { id: sizes['Único'], label: 'Único' },
              color: '',
              quantity: 1,
              unitPrice: 8000,
              lineTotal: 8000,
              available: 5,
            },
          ],
          total: 28000,
          amountDue: 28000,
          storeCredit: null,
          installmentAmount: null,
        });
        expect(JSON.stringify(res.body)).not.toMatch(/cost|cardSurchargePct/i);
      }
      await nothingSaved();
      expect(await stockOf(v.sNegro)).toBe(3);
    });

    it('con CARD usa el precio tarjeta, aunque tenga promo', async () => {
      const res = await preview(employee, {
        items: [
          { variantId: v.sNegro, quantity: 1 },
          { variantId: v.top, quantity: 2 },
        ],
        priceList: 'CARD',
      }).expect(200);
      expect(res.body.priceList).toBe('CARD');
      expect(
        res.body.items.map((i: { unitPrice: number }) => i.unitPrice),
      ).toEqual([13500, 12150]);
      expect(res.body.total).toBe(37800);
    });

    it('responde los mismos errores de las líneas que la venta', async () => {
      let res = await preview(owner, {
        items: [{ variantId: v.lRojo, quantity: 1 }],
        priceList: 'CASH',
      }).expect(400);
      expect(res.body.code).toBe('VARIANT_NOT_AVAILABLE');

      res = await preview(owner, {
        items: [
          { variantId: v.top, quantity: 1 },
          { variantId: v.top, quantity: 2 },
        ],
        priceList: 'CASH',
      }).expect(400);
      expect(res.body.code).toBe('DUPLICATE_ITEM');

      res = await preview(owner, {
        items: [{ variantId: v.mNegro, quantity: 2 }],
        priceList: 'CASH',
      }).expect(409);
      expect(res.body).toEqual({
        statusCode: 409,
        code: 'INSUFFICIENT_STOCK',
        message: 'No alcanza el stock de Remera lisa talle M Negro: quedan 1',
      });

      for (const body of [
        { items: [], priceList: 'CASH' },
        { items: [{ variantId: v.top, quantity: 1 }] },
        { items: [{ variantId: v.top, quantity: 1 }], priceList: 'PROMO' },
        { items: [{ variantId: v.top, quantity: 0 }], priceList: 'CASH' },
        {
          items: [{ variantId: v.top, quantity: 1 }],
          priceList: 'CASH',
          payments: [],
        },
      ]) {
        res = await preview(owner, body).expect(400);
        expect(res.body.code).toBe('VALIDATION_ERROR');
      }
      await nothingSaved();
    });

    it('pide sesión', async () => {
      await http()
        .post('/api/sales/preview')
        .send({ items: [{ variantId: v.top, quantity: 1 }], priceList: 'CASH' })
        .expect(401);
    });
  });

  describe('POST /sales', () => {
    it('la jefa y la empleada cargan una venta; el sistema pone usuaria y fecha y descuenta el stock (CA-07.1, 07.2)', async () => {
      const before = Date.now();
      const res = await sell(owner, {
        items: [
          { variantId: v.sNegro, quantity: 2 },
          { variantId: v.top, quantity: 1 },
        ],
        payments: [{ method: 'DEBIT', amount: 28000, reference: '  0042 ' }],
      }).expect(201);

      expect(res.body).toEqual({
        id: expect.any(Number),
        channel: 'STORE',
        status: 'COMPLETED',
        priceList: 'CASH',
        total: 28000,
        notes: null,
        seller: { id: ownerId, name: 'jefa' },
        createdAt: expect.any(String),
        items: [
          {
            id: expect.any(Number),
            variantId: v.sNegro,
            product: {
              id: expect.any(Number),
              code: 'R-02',
              name: 'Remera lisa',
            },
            size: { id: sizes.S, label: 'S' },
            color: 'Negro',
            quantity: 2,
            unitPrice: 10000,
            lineTotal: 20000,
          },
          {
            id: expect.any(Number),
            variantId: v.top,
            product: {
              id: expect.any(Number),
              code: 'T-01',
              name: 'Top promo',
            },
            size: { id: sizes['Único'], label: 'Único' },
            color: '',
            quantity: 1,
            unitPrice: 8000,
            lineTotal: 8000,
          },
        ],
        payments: [
          {
            id: expect.any(Number),
            method: 'DEBIT',
            amount: 28000,
            installments: null,
            installmentAmount: null,
            reference: '0042',
          },
        ],
        voidedAt: null,
        voidedBy: null,
        voidReason: null,
        exchanges: [],
        storeCredit: null,
      });
      const createdAt = new Date(res.body.createdAt).getTime();
      expect(createdAt).toBeGreaterThanOrEqual(before - 1000);
      expect(createdAt).toBeLessThanOrEqual(Date.now() + 1000);
      expect(await stockOf(v.sNegro)).toBe(1);
      expect(await stockOf(v.top)).toBe(4);

      const byEmployee = await sell(employee, {
        items: [{ variantId: v.sNegro, quantity: 1 }],
        payments: [{ method: 'QR', amount: 10000 }],
      }).expect(201);
      expect(byEmployee.body.seller).toEqual({ id: employeeId, name: 'zoe' });
      expect(await stockOf(v.sNegro)).toBe(0);
    });

    it('acepta efectivo, débito, transferencia y QR', async () => {
      for (const method of ['CASH', 'DEBIT', 'TRANSFER', 'QR']) {
        const res = await sell(employee, {
          items: [{ variantId: v.top, quantity: 1 }],
          payments: [{ method, amount: 8000 }],
        }).expect(201);
        expect(res.body.payments[0].method).toBe(method);
      }
      expect(await stockOf(v.top)).toBe(1);
    });

    it('la usuaria y la fecha no se pueden mandar (CA-07.1)', async () => {
      for (const extra of [
        { sellerId: employeeId },
        { createdAt: '2020-01-01T00:00:00Z' },
        { priceList: 'CARD' },
        { total: 1 },
      ]) {
        await sell(owner, {
          items: [{ variantId: v.top, quantity: 1 }],
          payments: cash(8000),
          ...extra,
        }).expect(400);
      }
      await nothingSaved();
    });

    it('cada línea deja un movimiento SALE con cantidad negativa, stock resultante, usuaria y la venta (CA-07.5)', async () => {
      const res = await sell(employee, {
        items: [
          { variantId: v.top, quantity: 2 },
          { variantId: v.sNegro, quantity: 3 },
        ],
        payments: cash(46000),
      }).expect(201);
      const movements = await prisma.stockMovement.findMany({
        orderBy: { variantId: 'asc' },
      });
      expect(movements).toEqual(
        [
          { variantId: v.sNegro, quantity: -3, stockAfter: 0 },
          { variantId: v.top, quantity: -2, stockAfter: 3 },
        ]
          .sort((a, b) => a.variantId - b.variantId)
          .map((m) =>
            expect.objectContaining({
              ...m,
              type: 'SALE',
              userId: employeeId,
              saleId: res.body.id,
              reason: `Venta #${res.body.id}`,
              createdAt: expect.any(Date),
            }),
          ),
      );
    });

    it('si no alcanza el stock responde 409 con lo que queda y no guarda nada (CA-07.3, 07.4)', async () => {
      let res = await sell(employee, {
        items: [
          { variantId: v.sNegro, quantity: 1 },
          { variantId: v.mNegro, quantity: 2 },
        ],
        payments: cash(30000),
      }).expect(409);
      expect(res.body).toEqual({
        statusCode: 409,
        code: 'INSUFFICIENT_STOCK',
        message: 'No alcanza el stock de Remera lisa talle M Negro: quedan 1',
      });

      // Sin color, no se agrega nada después del talle.
      res = await sell(employee, {
        items: [{ variantId: v.top, quantity: 6 }],
        payments: cash(48000),
      }).expect(409);
      expect(res.body.message).toBe(
        'No alcanza el stock de Top promo talle Único: quedan 5',
      );

      await nothingSaved();
      expect(await stockOf(v.sNegro)).toBe(3);
      expect(await stockOf(v.mNegro)).toBe(1);
      expect(await stockOf(v.top)).toBe(5);
    });

    it('dos ventas a la vez de la última unidad: una se guarda y la otra recibe 409 (CA-07.3, §8 #12)', async () => {
      const body = {
        items: [
          { variantId: v.sNegro, quantity: 1 },
          { variantId: v.mNegro, quantity: 1 },
        ],
        payments: cash(20000),
      };
      // La otra en orden inverso: con el bloqueo por id no se traban.
      const reversed = { ...body, items: [...body.items].reverse() };
      const results = await Promise.all([
        sell(owner, body),
        sell(employee, reversed),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(await stockOf(v.mNegro)).toBe(0);
      expect(await stockOf(v.sNegro)).toBe(2);
      expect(await prisma.sale.count()).toBe(1);
      expect(await prisma.stockMovement.count()).toBe(2);
    });

    it('los pagos tienen que sumar exacto el total, en pesos; si no, no guarda nada (CA-07.4)', async () => {
      let res = await sell(owner, {
        items: [
          { variantId: v.sNegro, quantity: 2 },
          { variantId: v.top, quantity: 1 },
        ],
        payments: cash(27999.99),
      }).expect(400);
      expect(res.body).toEqual({
        statusCode: 400,
        code: 'PAYMENTS_TOTAL_MISMATCH',
        message: 'Los pagos tienen que sumar $ 28.000',
      });

      const [conCentavos] = await product('C-01', 'Media', { cash: 1234.5 }, [
        { size: 'Único', stock: 2 },
      ]);
      res = await sell(owner, {
        items: [{ variantId: conCentavos, quantity: 1 }],
        payments: cash(1234),
      }).expect(400);
      expect(res.body.message).toBe('Los pagos tienen que sumar $ 1.234,50');
      await nothingSaved();

      // Con centavos exactos, sí.
      res = await sell(owner, {
        items: [{ variantId: conCentavos, quantity: 2 }],
        payments: cash(2469),
      }).expect(201);
      expect(res.body.total).toBe(2469);
      expect(res.body.items[0].unitPrice).toBe(1234.5);
    });

    it('no vende prendas ni talles dados de baja, ni variantes que no existen (CA-07.7)', async () => {
      for (const variantId of [v.lRojo, v.viejo, 999999]) {
        const res = await sell(owner, {
          items: [
            { variantId: v.top, quantity: 1 },
            { variantId, quantity: 1 },
          ],
          payments: cash(28000),
        }).expect(400);
        expect(res.body).toEqual({
          statusCode: 400,
          code: 'VARIANT_NOT_AVAILABLE',
          message: 'Esa prenda o talle ya no está disponible',
        });
      }
      await nothingSaved();
    });

    it('la misma variante en dos líneas: 400 DUPLICATE_ITEM', async () => {
      const res = await sell(owner, {
        items: [
          { variantId: v.top, quantity: 1 },
          { variantId: v.top, quantity: 1 },
        ],
        payments: cash(16000),
      }).expect(400);
      expect(res.body).toEqual({
        statusCode: 400,
        code: 'DUPLICATE_ITEM',
        message: 'Esa prenda y talle ya están en la venta',
      });
      await nothingSaved();
    });

    it('guarda el precio cobrado: si después cambia el precio, la venta no cambia (CA-07.6)', async () => {
      const res = await sell(owner, {
        items: [{ variantId: v.top, quantity: 2 }],
        payments: cash(16000),
      }).expect(201);
      await prisma.product.updateMany({
        data: { cashPrice: 50000, promoPrice: null },
      });
      const again = await get(owner, `/api/sales/${res.body.id}`).expect(200);
      expect(again.body.total).toBe(16000);
      expect(again.body.items[0]).toMatchObject({
        unitPrice: 8000,
        lineTotal: 16000,
      });
    });

    it('valida el cuerpo con mensajes en castellano', async () => {
      const item = { variantId: v.top, quantity: 1 };
      const cases: [object, string][] = [
        [{ items: [], payments: cash(1) }, 'Agregá al menos una prenda'],
        [{ payments: cash(1) }, 'Agregá al menos una prenda'],
        [
          {
            items: Array.from({ length: 51 }, (_, i) => ({
              variantId: i + 1,
              quantity: 1,
            })),
            payments: cash(1),
          },
          'La venta puede tener hasta 50 líneas',
        ],
        [
          { items: [{ ...item, quantity: 0 }], payments: cash(1) },
          'La cantidad tiene que ser un entero de 1 a 999',
        ],
        [
          { items: [{ ...item, quantity: 1000 }], payments: cash(1) },
          'La cantidad tiene que ser un entero de 1 a 999',
        ],
        [
          { items: [{ ...item, quantity: 1.5 }], payments: cash(1) },
          'La cantidad tiene que ser un entero de 1 a 999',
        ],
        [
          { items: [{ variantId: 'x', quantity: 1 }], payments: cash(1) },
          'Elegí una prenda y talle válidos',
        ],
        [{ items: [item], payments: [] }, 'Elegí el medio de pago'],
        [
          {
            items: [item],
            payments: ['CASH', 'DEBIT', 'TRANSFER', 'QR', 'CASH'].map(
              (method) => ({
                method,
                amount: 1600,
              }),
            ),
          },
          'La venta puede tener hasta 4 medios de pago',
        ],
        [
          { items: [item], payments: [{ method: 'VOUCHER', amount: 8000 }] },
          'El medio de pago tiene que ser efectivo, débito, crédito, transferencia o QR',
        ],
        [
          { items: [item], payments: [{ method: 'CREDIT', amount: 12150 }] },
          'Elegí 1, 3 o 6 cuotas',
        ],
        [
          {
            items: [item],
            payments: [{ method: 'CREDIT', amount: 12150, installments: 2 }],
          },
          'Elegí 1, 3 o 6 cuotas',
        ],
        [
          {
            items: [item],
            payments: [{ method: 'CREDIT', amount: 12150, installments: '3' }],
          },
          'Elegí 1, 3 o 6 cuotas',
        ],
        [
          {
            items: [item],
            payments: [{ method: 'CREDIT', amount: 12150, installments: 12 }],
          },
          'Elegí 1, 3 o 6 cuotas',
        ],
        [
          {
            items: [item],
            payments: [{ method: 'QR', amount: 8000, installments: 3 }],
          },
          'Las cuotas son solo para el pago con crédito',
        ],
        [
          {
            items: [item],
            payments: [{ method: 'CASH', amount: 8000, installments: 1 }],
          },
          'Las cuotas son solo para el pago con crédito',
        ],
        [
          { items: [item], payments: cash(-1) },
          'El monto tiene que ser mayor que 0',
        ],
        [
          { items: [item], payments: cash(0) },
          'El monto tiene que ser mayor que 0',
        ],
        [
          { items: [item], payments: cash(8000.001) },
          'El monto tiene que ser un número con hasta 2 decimales',
        ],
        [
          {
            items: [item],
            payments: [
              { method: 'CASH', amount: 8000, reference: 'x'.repeat(61) },
            ],
          },
          'La referencia puede tener hasta 60 caracteres',
        ],
      ];
      for (const [body, message] of cases) {
        const res = await sell(employee, body).expect(400);
        expect(res.body.code).toBe('VALIDATION_ERROR');
        expect(res.body.message).toContain(message);
      }
      await nothingSaved();
    });

    it('pide sesión', async () => {
      await http()
        .post('/api/sales')
        .send({
          items: [{ variantId: v.top, quantity: 1 }],
          payments: cash(8000),
        })
        .expect(401);
      await nothingSaved();
    });

    it('una venta de 50 líneas responde en 3 segundos o menos (CA-07.9, RNF-02)', async () => {
      const ids: number[] = [];
      for (let i = 0; i < 50; i++) {
        ids.push(
          ...(await product(`P-${i}`, `Prenda ${i}`, { cash: 1000 }, [
            { size: 'M', stock: 10 },
          ])),
        );
      }
      const start = Date.now();
      const res = await sell(employee, {
        items: ids.map((variantId) => ({ variantId, quantity: 2 })),
        payments: cash(100000),
      }).expect(201);
      expect(Date.now() - start).toBeLessThanOrEqual(3000);
      expect(res.body.items).toHaveLength(50);
      expect(await prisma.stockMovement.count()).toBe(50);
    });
  });

  // HU-08: medio de pago y precio según el medio (RF-18, RF-23; contrato S3 §3.2, §8 #3 y §9 P1).
  describe('Medios de pago y precio (HU-08)', () => {
    // Stock de sobra para varias ventas seguidas.
    beforeEach(async () => {
      await prisma.productVariant.updateMany({
        where: { id: { in: [v.sNegro, v.top] } },
        data: { stock: 50 },
      });
    });

    const body = (payment: object) => ({
      items: [
        { variantId: v.sNegro, quantity: 2 },
        { variantId: v.top, quantity: 1 },
      ],
      payments: [payment],
    });

    it('efectivo, débito, transferencia y QR cobran el precio efectivo, con la promo si tiene (CA-08.2, 08.5)', async () => {
      for (const method of ['CASH', 'DEBIT', 'TRANSFER', 'QR']) {
        const res = await sell(
          employee,
          body({ method, amount: 28000 }),
        ).expect(201);
        expect(res.body).toMatchObject({
          priceList: 'CASH',
          total: 28000,
          items: [{ unitPrice: 10000 }, { unitPrice: 8000 }],
          payments: [{ method, amount: 28000, installments: null }],
        });
      }
    });

    it('crédito cobra el precio tarjeta, aunque la prenda tenga promo, igual en 1, 3 o 6 cuotas (CA-08.3, 08.4, 08.5)', async () => {
      // 2 × 13.500 + 1 × 12.150 (precio tarjeta del top, no su promo).
      for (const installments of [1, 3, 6]) {
        const res = await sell(
          owner,
          body({ method: 'CREDIT', amount: 39150, installments }),
        ).expect(201);
        expect(res.body).toMatchObject({
          priceList: 'CARD',
          total: 39150,
          items: [
            { unitPrice: 13500, lineTotal: 27000 },
            { unitPrice: 12150, lineTotal: 12150 },
          ],
          payments: [{ method: 'CREDIT', amount: 39150, installments }],
        });
      }
      const saved = await prisma.salePayment.findMany({
        orderBy: { id: 'asc' },
      });
      expect(saved.map((p) => p.installments)).toEqual([1, 3, 6]);
      expect(await stockOf(v.sNegro)).toBe(50 - 3 * 2);
    });

    it('con crédito, pagar el total en efectivo no alcanza: 400 con el total a precio tarjeta (CA-08.3)', async () => {
      const res = await sell(
        employee,
        body({ method: 'CREDIT', amount: 28000, installments: 3 }),
      ).expect(400);
      expect(res.body).toEqual({
        statusCode: 400,
        code: 'PAYMENTS_TOTAL_MISMATCH',
        message: 'Los pagos tienen que sumar $ 39.150',
      });
      await nothingSaved();
    });

    it('el preview con CARD da lo mismo que cobra la venta con crédito (CA-08.6)', async () => {
      const preview = await http()
        .post('/api/sales/preview')
        .set('Authorization', `Bearer ${employee}`)
        .send({ items: body({}).items, priceList: 'CARD' })
        .expect(200);
      const sale = await sell(
        employee,
        body({ method: 'CREDIT', amount: preview.body.total, installments: 6 }),
      ).expect(201);
      expect(sale.body.total).toBe(preview.body.total);
      expect(
        sale.body.items.map((i: { unitPrice: number }) => i.unitPrice),
      ).toEqual(
        preview.body.items.map((i: { unitPrice: number }) => i.unitPrice),
      );
    });
  });

  // HU-08: valor de cada cuota, solo para mostrar (contrato S3 §8 #14).
  describe('Valor de cada cuota (HU-08)', () => {
    const preview = (body: object) =>
      http()
        .post('/api/sales/preview')
        .set('Authorization', `Bearer ${employee}`)
        .send(body);

    it('el preview con cuotas devuelve el valor de cada una, redondeado a pesos', async () => {
      const items = [
        { variantId: v.sNegro, quantity: 2 },
        { variantId: v.top, quantity: 1 },
      ];
      let res = await preview({
        items,
        priceList: 'CARD',
        installments: 6,
      }).expect(200);
      expect(res.body).toMatchObject({ total: 39150, installmentAmount: 6525 });

      res = await preview({ items, priceList: 'CARD' }).expect(200);
      expect(res.body.installmentAmount).toBeNull();

      const [diez] = await product(
        'D-01',
        'Saco',
        { cash: 8000, card: 10000 },
        [{ size: 'M', stock: 2 }],
      );
      res = await preview({
        items: [{ variantId: diez, quantity: 1 }],
        priceList: 'CARD',
        installments: 3,
      }).expect(200);
      expect(res.body).toMatchObject({ total: 10000, installmentAmount: 3333 });
    });

    it('las cuotas del preview son solo con CARD y de 1, 3 o 6', async () => {
      const items = [{ variantId: v.top, quantity: 1 }];
      let res = await preview({
        items,
        priceList: 'CASH',
        installments: 3,
      }).expect(400);
      expect(res.body.message).toContain(
        'Las cuotas son solo para el pago con crédito',
      );
      for (const installments of [2, 0, '3', null]) {
        res = await preview({ items, priceList: 'CARD', installments }).expect(
          400,
        );
        expect(res.body.message).toContain('Elegí 1, 3 o 6 cuotas');
      }
    });

    it('la venta con crédito trae el valor de cada cuota; los otros medios, null', async () => {
      const credit = await sell(owner, {
        items: [{ variantId: v.sNegro, quantity: 1 }],
        payments: [{ method: 'CREDIT', amount: 13500, installments: 6 }],
      }).expect(201);
      expect(credit.body.payments[0]).toMatchObject({
        installments: 6,
        installmentAmount: 2250,
      });
      const detail = await get(employee, `/api/sales/${credit.body.id}`).expect(
        200,
      );
      expect(detail.body.payments[0].installmentAmount).toBe(2250);

      const cashSale = await sell(owner, {
        items: [{ variantId: v.top, quantity: 1 }],
        payments: cash(8000),
      }).expect(201);
      expect(cashSale.body.payments[0].installmentAmount).toBeNull();
    });
  });

  // HU-09: pago mixto (RF-24; contrato S3 §3.2 regla 4, §8 #7 y #8).
  describe('Pago mixto (HU-09)', () => {
    beforeEach(async () => {
      await prisma.productVariant.updateMany({
        where: { id: { in: [v.sNegro, v.top] } },
        data: { stock: 50 },
      });
    });

    it('se paga con dos, tres o cuatro medios, cada uno con su monto (CA-09.1, 09.3)', async () => {
      // 2 × 10.000 + 8.000 (promo) = 28.000, a precio efectivo.
      const items = [
        { variantId: v.sNegro, quantity: 2 },
        { variantId: v.top, quantity: 1 },
      ];
      const splits = [
        [
          { method: 'CASH', amount: 14000 },
          { method: 'TRANSFER', amount: 14000 },
        ],
        [
          { method: 'QR', amount: 10000.5 },
          { method: 'DEBIT', amount: 9999.5 },
          { method: 'CASH', amount: 8000 },
        ],
        [
          { method: 'CASH', amount: 7000 },
          { method: 'DEBIT', amount: 7000 },
          { method: 'TRANSFER', amount: 7000 },
          { method: 'QR', amount: 7000 },
        ],
      ];
      for (const payments of splits) {
        const res = await sell(employee, { items, payments }).expect(201);
        expect(res.body).toMatchObject({ priceList: 'CASH', total: 28000 });
        expect(
          res.body.payments.map((p: { method: string; amount: number }) => [
            p.method,
            p.amount,
          ]),
        ).toEqual(payments.map((p) => [p.method, p.amount]));
        const detail = await get(owner, `/api/sales/${res.body.id}`).expect(
          200,
        );
        expect(detail.body.payments).toHaveLength(payments.length);
      }
    });

    it('si los pagos no suman exacto el total: 400 y no se guarda nada (CA-09.2)', async () => {
      for (const second of [13999.99, 14000.01, 20000]) {
        const res = await sell(employee, {
          items: [
            { variantId: v.sNegro, quantity: 2 },
            { variantId: v.top, quantity: 1 },
          ],
          payments: [
            { method: 'CASH', amount: 14000 },
            { method: 'TRANSFER', amount: second },
          ],
        }).expect(400);
        expect(res.body).toEqual({
          statusCode: 400,
          code: 'PAYMENTS_TOTAL_MISMATCH',
          message: 'Los pagos tienen que sumar $ 28.000',
        });
      }
      await nothingSaved();
    });

    it('crédito con otro medio: toda la venta a precio tarjeta, con la cuota del monto con crédito (CA-09.4)', async () => {
      const items = [{ variantId: v.sNegro, quantity: 1 }];
      const res = await sell(owner, {
        items,
        payments: [
          { method: 'CASH', amount: 5000 },
          { method: 'CREDIT', amount: 8500, installments: 3 },
        ],
      }).expect(201);
      expect(res.body).toMatchObject({
        priceList: 'CARD',
        total: 13500,
        items: [{ unitPrice: 13500 }],
        payments: [
          {
            method: 'CASH',
            amount: 5000,
            installments: null,
            installmentAmount: null,
          },
          // 8.500 ÷ 3 = 2.833,33 → 2.833.
          {
            method: 'CREDIT',
            amount: 8500,
            installments: 3,
            installmentAmount: 2833,
          },
        ],
      });

      // Al precio efectivo no alcanza: hay crédito, así que el total es el de tarjeta.
      const short = await sell(owner, {
        items,
        payments: [
          { method: 'CASH', amount: 5000 },
          { method: 'CREDIT', amount: 5000, installments: 1 },
        ],
      }).expect(400);
      expect(short.body.message).toBe('Los pagos tienen que sumar $ 13.500');
    });

    it('el mismo medio dos veces: 400 DUPLICATE_PAYMENT_METHOD y no se guarda nada', async () => {
      const res = await sell(employee, {
        items: [{ variantId: v.top, quantity: 1 }],
        payments: [
          { method: 'CASH', amount: 4000 },
          { method: 'CASH', amount: 4000 },
        ],
      }).expect(400);
      expect(res.body).toEqual({
        statusCode: 400,
        code: 'DUPLICATE_PAYMENT_METHOD',
        message: 'Ese medio de pago ya está en la venta',
      });
      await nothingSaved();
    });

    it('el medio repetido se revisa antes que el stock', async () => {
      const res = await sell(employee, {
        items: [{ variantId: v.top, quantity: 999 }],
        payments: [
          { method: 'QR', amount: 1 },
          { method: 'QR', amount: 1 },
        ],
      }).expect(400);
      expect(res.body.code).toBe('DUPLICATE_PAYMENT_METHOD');
    });

    it('el preview calcula la cuota sobre el monto con crédito (§3.1, §8 #14)', async () => {
      const preview = (body: object) =>
        http()
          .post('/api/sales/preview')
          .set('Authorization', `Bearer ${employee}`)
          .send(body);
      const items = [{ variantId: v.sNegro, quantity: 1 }];
      let res = await preview({
        items,
        priceList: 'CARD',
        installments: 3,
        creditAmount: 8500,
      }).expect(200);
      expect(res.body).toMatchObject({ total: 13500, installmentAmount: 2833 });

      // Sin cuotas no hay valor de cuota, aunque venga el monto.
      res = await preview({
        items,
        priceList: 'CARD',
        creditAmount: 8500,
      }).expect(200);
      expect(res.body.installmentAmount).toBeNull();

      for (const body of [
        { items, priceList: 'CASH', creditAmount: 8500 },
        { items, priceList: 'CARD', installments: 3, creditAmount: 0 },
        { items, priceList: 'CARD', installments: 3, creditAmount: 1.234 },
      ]) {
        res = await preview(body).expect(400);
        expect(res.body.code).toBe('VALIDATION_ERROR');
      }
      res = await preview({
        items,
        priceList: 'CASH',
        creditAmount: 8500,
      }).expect(400);
      expect(res.body.message).toContain(
        'El monto con crédito es solo para el pago con crédito',
      );
    });
  });

  // HU-11: ventas de Córdoba (RF-26; contrato S3 §3.2, §8 #13).
  describe('Ventas de Córdoba (HU-11)', () => {
    it('cualquier usuaria la carga; descuenta del mismo stock y queda marcada (CA-11.1 a 11.3)', async () => {
      // Stock de S Negro: 3.
      for (const [token, quantity] of [
        [employee, 1],
        [owner, 1],
      ] as const) {
        const res = await sell(token, {
          items: [{ variantId: v.sNegro, quantity }],
          payments: cash(10000),
          channel: 'CORDOBA',
          notes: '  Clienta: Ana · envío por correo  ',
        }).expect(201);
        expect(res.body).toMatchObject({
          channel: 'CORDOBA',
          notes: 'Clienta: Ana · envío por correo',
        });
        const movements = await prisma.stockMovement.findMany({
          where: { saleId: res.body.id },
        });
        expect(movements).toEqual([
          expect.objectContaining({
            type: 'SALE',
            quantity: -1,
            reason: `Venta de Córdoba #${res.body.id}`,
          }),
        ]);
        const detail = await get(employee, `/api/sales/${res.body.id}`).expect(
          200,
        );
        expect(detail.body).toMatchObject({
          channel: 'CORDOBA',
          notes: res.body.notes,
        });
      }
      expect(await stockOf(v.sNegro)).toBe(1);

      // Una del local sobre la misma variante sigue bajando el mismo stock.
      const local = await sell(employee, {
        items: [{ variantId: v.sNegro, quantity: 1 }],
        payments: cash(10000),
      }).expect(201);
      expect(local.body).toMatchObject({ channel: 'STORE', notes: null });
      expect(await stockOf(v.sNegro)).toBe(0);

      // Si ya no alcanza, Córdoba recibe el mismo 409.
      const res = await sell(employee, {
        items: [{ variantId: v.sNegro, quantity: 1 }],
        payments: cash(10000),
        channel: 'CORDOBA',
      }).expect(409);
      expect(res.body.code).toBe('INSUFFICIENT_STOCK');

      const list = await get(employee, '/api/sales').expect(200);
      expect(
        list.body.items.map((s: { channel: string }) => s.channel),
      ).toEqual(['STORE', 'CORDOBA', 'CORDOBA']);
    });

    it('se cobra igual que en el local: crédito combinado y medio repetido (CA-11.4)', async () => {
      const res = await sell(employee, {
        items: [{ variantId: v.top, quantity: 1 }],
        payments: [
          { method: 'TRANSFER', amount: 6000 },
          { method: 'CREDIT', amount: 6150, installments: 3 },
        ],
        channel: 'CORDOBA',
      }).expect(201);
      expect(res.body).toMatchObject({
        channel: 'CORDOBA',
        priceList: 'CARD',
        total: 12150,
      });

      const dup = await sell(employee, {
        items: [{ variantId: v.top, quantity: 1 }],
        payments: [
          { method: 'QR', amount: 4000 },
          { method: 'QR', amount: 4000 },
        ],
        channel: 'CORDOBA',
      }).expect(400);
      expect(dup.body.code).toBe('DUPLICATE_PAYMENT_METHOD');
    });

    it('la nota es opcional en cualquier venta: vacía queda null', async () => {
      for (const notes of ['', '   ']) {
        const res = await sell(employee, {
          items: [{ variantId: v.top, quantity: 1 }],
          payments: cash(8000),
          channel: 'CORDOBA',
          notes,
        }).expect(201);
        expect(res.body.notes).toBeNull();
      }
      const local = await sell(employee, {
        items: [{ variantId: v.top, quantity: 1 }],
        payments: cash(8000),
        notes: 'Se la lleva puesta',
      }).expect(201);
      expect(local.body).toMatchObject({
        channel: 'STORE',
        notes: 'Se la lleva puesta',
      });
    });

    it('valida el lugar y la nota, y no guarda nada', async () => {
      const base = {
        items: [{ variantId: v.top, quantity: 1 }],
        payments: cash(8000),
      };
      const cases: [object, string][] = [
        [
          { channel: 'ONLINE' },
          'El lugar de venta tiene que ser el local o Córdoba',
        ],
        [
          { channel: 'cordoba' },
          'El lugar de venta tiene que ser el local o Córdoba',
        ],
        [{ notes: 42 }, 'La nota tiene que ser un texto'],
        [
          { notes: 'x'.repeat(201) },
          'La nota puede tener hasta 200 caracteres',
        ],
      ];
      for (const [extra, message] of cases) {
        const res = await sell(employee, { ...base, ...extra }).expect(400);
        expect(res.body.code).toBe('VALIDATION_ERROR');
        expect(res.body.message).toContain(message);
      }
      await sell(employee, { ...base, notes: 'x'.repeat(200) }).expect(201);
    });
  });

  // HU-10: anular una venta (RF-25, RNF-07, RNF-09; contrato S3 §3.5, §8 #10 y #11).
  describe('POST /sales/:id/void (HU-10)', () => {
    const voidSale = (token: string, id: number, body: object) =>
      http()
        .post(`/api/sales/${id}/void`)
        .set('Authorization', `Bearer ${token}`)
        .send(body);

    /** Venta de 2 × S Negro y 1 Top (28.000 a precio efectivo). Stock: S Negro 3 → 1, Top 5 → 4. */
    async function twoLineSale() {
      const res = await sell(employee, {
        items: [
          { variantId: v.sNegro, quantity: 2 },
          { variantId: v.top, quantity: 1 },
        ],
        payments: cash(28000),
      }).expect(201);
      return res.body.id as number;
    }

    it('la jefa anula: devuelve el stock con un SALE_VOID por línea y la venta queda (CA-10.2, 10.3)', async () => {
      const id = await twoLineSale();
      expect(await stockOf(v.sNegro)).toBe(1);

      const res = await voidSale(owner, id, {
        reason: '  Cambio de talle  ',
      }).expect(200);
      expect(res.body).toMatchObject({
        id,
        status: 'VOIDED',
        voidedAt: expect.any(String),
        voidedBy: { id: ownerId, name: 'jefa' },
        voidReason: 'Cambio de talle',
        total: 28000,
      });
      expect(new Date(res.body.voidedAt).getTime()).toBeGreaterThan(
        Date.now() - 60_000,
      );
      expect(await stockOf(v.sNegro)).toBe(3);
      expect(await stockOf(v.top)).toBe(5);

      const movements = await prisma.stockMovement.findMany({
        where: { saleId: id, type: 'SALE_VOID' },
        orderBy: { variantId: 'asc' },
      });
      expect(movements).toEqual([
        expect.objectContaining({
          variantId: v.sNegro,
          quantity: 2,
          stockAfter: 3,
          userId: ownerId,
          reason: `Anulación de la venta #${id}: Cambio de talle`,
        }),
        expect.objectContaining({
          variantId: v.top,
          quantity: 1,
          stockAfter: 5,
          userId: ownerId,
          reason: `Anulación de la venta #${id}: Cambio de talle`,
        }),
      ]);
      // Nada se borra: siguen los movimientos de la venta, sus líneas y sus pagos.
      expect(
        await prisma.stockMovement.count({
          where: { saleId: id, type: 'SALE' },
        }),
      ).toBe(2);
      expect(await prisma.saleItem.count({ where: { saleId: id } })).toBe(2);
      expect(await prisma.salePayment.count({ where: { saleId: id } })).toBe(1);

      const detail = await get(employee, `/api/sales/${id}`).expect(200);
      expect(detail.body).toMatchObject({
        status: 'VOIDED',
        voidedBy: { id: ownerId },
        voidReason: 'Cambio de talle',
      });
      const list = await get(employee, '/api/sales').expect(200);
      expect(list.body.items).toEqual([
        expect.objectContaining({ id, status: 'VOIDED' }),
      ]);
    });

    it('una venta anulada no se anula otra vez: 409 y no devuelve stock (CA-10.4)', async () => {
      const id = await twoLineSale();
      await voidSale(owner, id, { reason: 'Error de carga' }).expect(200);
      const res = await voidSale(owner, id, { reason: 'Otra vez' }).expect(409);
      expect(res.body).toEqual({
        statusCode: 409,
        code: 'SALE_ALREADY_VOIDED',
        message: 'Esa venta ya está anulada',
      });
      expect(await stockOf(v.sNegro)).toBe(3);
      expect(
        await prisma.stockMovement.count({ where: { type: 'SALE_VOID' } }),
      ).toBe(2);
      const sale = await prisma.sale.findUniqueOrThrow({ where: { id } });
      expect(sale.voidReason).toBe('Error de carga');
    });

    it('dos anulaciones a la vez: una sola devuelve el stock (CA-10.4)', async () => {
      const id = await twoLineSale();
      const results = await Promise.all([
        voidSale(owner, id, { reason: 'Primera' }),
        voidSale(owner, id, { reason: 'Segunda' }),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(await stockOf(v.sNegro)).toBe(3);
      expect(await stockOf(v.top)).toBe(5);
      expect(
        await prisma.stockMovement.count({ where: { type: 'SALE_VOID' } }),
      ).toBe(2);
    });

    it('devuelve el stock aunque la variante y la prenda estén dadas de baja (§8 #10)', async () => {
      const id = await twoLineSale();
      const variant = await prisma.productVariant.update({
        where: { id: v.sNegro },
        data: { active: false },
      });
      await prisma.product.update({
        where: { id: variant.productId },
        data: { active: false },
      });

      await voidSale(owner, id, { reason: 'Devolución' }).expect(200);
      expect(await stockOf(v.sNegro)).toBe(3);
    });

    it('la empleada recibe 403 y no cambia nada; sin sesión, 401 (CA-10.1)', async () => {
      const id = await twoLineSale();
      const res = await voidSale(employee, id, {
        reason: 'Me equivoqué',
      }).expect(403);
      expect(res.body).toEqual({
        statusCode: 403,
        code: 'FORBIDDEN',
        message: 'No tenés permiso para esta acción',
      });
      await http()
        .post(`/api/sales/${id}/void`)
        .send({ reason: 'x' })
        .expect(401);

      const sale = await prisma.sale.findUniqueOrThrow({ where: { id } });
      expect(sale).toMatchObject({
        status: 'COMPLETED',
        voidedAt: null,
        voidReason: null,
      });
      expect(await stockOf(v.sNegro)).toBe(1);
      expect(
        await prisma.stockMovement.count({ where: { type: 'SALE_VOID' } }),
      ).toBe(0);
    });

    it('el motivo es obligatorio, es texto y tiene hasta 200 caracteres (CA-10.1)', async () => {
      const id = await twoLineSale();
      const cases: [object, string][] = [
        [{}, 'Escribí el motivo de la anulación'],
        [{ reason: null }, 'Escribí el motivo de la anulación'],
        [{ reason: '' }, 'Escribí el motivo de la anulación'],
        [{ reason: '   ' }, 'Escribí el motivo de la anulación'],
        [{ reason: 42 }, 'El motivo tiene que ser un texto'],
        [
          { reason: 'x'.repeat(201) },
          'El motivo puede tener hasta 200 caracteres',
        ],
      ];
      for (const [body, message] of cases) {
        const res = await voidSale(owner, id, body).expect(400);
        expect(res.body.code).toBe('VALIDATION_ERROR');
        expect(res.body.message).toContain(message);
      }
      // Sin motivo sale un solo mensaje, no los tres.
      const empty = await voidSale(owner, id, {}).expect(400);
      expect(empty.body.message).toEqual(['Escribí el motivo de la anulación']);
      const extra = await voidSale(owner, id, {
        reason: 'Ok',
        items: [],
      }).expect(400);
      expect(extra.body.code).toBe('VALIDATION_ERROR');
      expect(await stockOf(v.sNegro)).toBe(1);

      await voidSale(owner, id, { reason: 'x'.repeat(200) }).expect(200);
    });

    it('venta que no existe: 404; id inválido: 400', async () => {
      const res = await voidSale(owner, 999999, { reason: 'Error' }).expect(
        404,
      );
      expect(res.body).toEqual({
        statusCode: 404,
        code: 'SALE_NOT_FOUND',
        message: 'No existe esa venta',
      });
      await voidSale(owner, 'abc' as unknown as number, {
        reason: 'Error',
      }).expect(400);
    });
  });

  describe('GET /sales y GET /sales/:id', () => {
    /**
     * Venta directo en la base, con fecha elegida. Un paso por tabla: el create anidado con dos relaciones
     * manda consultas en paralelo por la misma conexión (aviso de pg).
     */
    async function saleAt(
      createdAt: string,
      opts: { voided?: boolean; sellerId?: number; quantity?: number } = {},
    ) {
      const quantity = opts.quantity ?? 1;
      const sale = await prisma.sale.create({
        data: {
          priceList: 'CASH',
          total: 8000 * quantity,
          sellerId: opts.sellerId ?? ownerId,
          createdAt: new Date(createdAt),
          ...(opts.voided && {
            status: SaleStatus.VOIDED,
            voidedAt: new Date(createdAt),
            voidedById: ownerId,
            voidReason: 'Cambio de talle',
          }),
        },
      });
      await prisma.saleItem.create({
        data: {
          saleId: sale.id,
          variantId: v.top,
          quantity,
          unitPrice: 8000,
          lineTotal: 8000 * quantity,
        },
      });
      await prisma.salePayment.createMany({
        data: [
          { saleId: sale.id, method: 'CASH', amount: 4000 * quantity },
          { saleId: sale.id, method: 'TRANSFER', amount: 4000 * quantity },
        ],
      });
      return sale;
    }

    it('lista las del día en hora de Argentina, la más nueva primero, con las anuladas; las dos ven las de todas', async () => {
      // 09/12 23:30 en Argentina = 10/12 02:30 UTC.
      const late = await saleAt('2026-12-10T02:30:00Z', { quantity: 3 });
      const voided = await saleAt('2026-12-09T15:00:00Z', {
        voided: true,
        sellerId: employeeId,
      });
      const early = await saleAt('2026-12-09T03:00:00Z'); // 00:00 del 09/12
      await saleAt('2026-12-09T02:59:59Z'); // 08/12 23:59:59
      await saleAt('2026-12-10T03:00:00Z'); // 10/12 00:00

      for (const token of [owner, employee]) {
        const res = await get(token, '/api/sales?date=2026-12-09').expect(200);
        expect(res.body).toMatchObject({ total: 3, page: 1, pageSize: 30 });
        expect(res.body.items.map((s: { id: number }) => s.id)).toEqual([
          late.id,
          voided.id,
          early.id,
        ]);
        expect(res.body.items[0]).toEqual({
          id: late.id,
          channel: 'STORE',
          status: 'COMPLETED',
          total: 24000,
          seller: { id: ownerId, name: 'jefa' },
          createdAt: '2026-12-10T02:30:00.000Z',
          itemCount: 3,
          methods: ['CASH', 'TRANSFER'],
          usesStoreCredit: false,
        });
        expect(res.body.items[1]).toMatchObject({
          status: 'VOIDED',
          seller: { id: employeeId, name: 'zoe' },
        });
      }
    });

    it('sin fecha, las de hoy', async () => {
      await saleAt('2026-01-01T15:00:00Z');
      const res = await sell(employee, {
        items: [{ variantId: v.top, quantity: 1 }],
        payments: cash(8000),
      }).expect(201);
      const list = await get(owner, '/api/sales').expect(200);
      expect(list.body.items.map((s: { id: number }) => s.id)).toEqual([
        res.body.id,
      ]);
    });

    it('pagina', async () => {
      for (let h = 10; h < 15; h++) await saleAt(`2026-12-09T${h}:00:00Z`);
      const res = await get(
        owner,
        '/api/sales?date=2026-12-09&page=2&pageSize=2',
      ).expect(200);
      expect(res.body).toMatchObject({ total: 5, page: 2, pageSize: 2 });
      expect(
        res.body.items.map((s: { createdAt: string }) => s.createdAt),
      ).toEqual(['2026-12-09T12:00:00.000Z', '2026-12-09T11:00:00.000Z']);
    });

    it('valida la fecha y el paginado', async () => {
      for (const q of [
        'date=2026-13-01',
        'date=2026-02-30',
        'date=16/12/2026',
        'date=2026-12-9',
        'page=0',
        'pageSize=101',
        'pageSize=x',
      ]) {
        const res = await get(owner, `/api/sales?${q}`).expect(400);
        expect(res.body.code).toBe('VALIDATION_ERROR');
      }
    });

    it('el detalle trae líneas y pagos; si no existe, 404 SALE_NOT_FOUND', async () => {
      const sale = await saleAt('2026-12-09T15:00:00Z', { voided: true });
      const res = await get(employee, `/api/sales/${sale.id}`).expect(200);
      expect(res.body).toMatchObject({
        id: sale.id,
        status: 'VOIDED',
        voidedAt: '2026-12-09T15:00:00.000Z',
        voidedBy: { id: ownerId, name: 'jefa' },
        voidReason: 'Cambio de talle',
        items: [
          { variantId: v.top, quantity: 1, unitPrice: 8000, lineTotal: 8000 },
        ],
        payments: [
          { method: 'CASH', amount: 4000, installments: null, reference: null },
          {
            method: 'TRANSFER',
            amount: 4000,
            installments: null,
            reference: null,
          },
        ],
      });

      const missing = await get(owner, '/api/sales/99999').expect(404);
      expect(missing.body).toEqual({
        statusCode: 404,
        code: 'SALE_NOT_FOUND',
        message: 'No existe esa venta',
      });
      await get(owner, '/api/sales/abc').expect(400);
    });

    it('ninguna respuesta de ventas lleva costo ni % de recargo, para ninguna de las dos (CA-07.10, RF-19)', async () => {
      for (const token of [owner, employee]) {
        const created = await sell(token, {
          items: [{ variantId: v.top, quantity: 1 }],
          payments: cash(8000),
        }).expect(201);
        const list = await get(token, '/api/sales').expect(200);
        const detail = await get(token, `/api/sales/${created.body.id}`).expect(
          200,
        );
        for (const body of [created.body, list.body, detail.body]) {
          const json = JSON.stringify(body);
          expect(json).not.toMatch(
            /cost|cardSurchargePct|cardPrice|cashPrice/i,
          );
        }
      }
    });

    it('pide sesión', async () => {
      await http().get('/api/sales').expect(401);
      await http().get('/api/sales/1').expect(401);
    });
  });
});

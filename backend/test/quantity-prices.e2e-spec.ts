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
  if (message !== undefined) expect(res.body.message).toBe(message);
}

interface ProductBody {
  id: number;
  quantityPrices: { quantity: number; totalPrice: number }[];
  variants: { id: number }[];
}

// HU-29, segunda parte: precios por cantidad (RF-07, RF-18; contrato S4 §3.11.2). Datos ficticios, con los
// montos del ejemplo del plan: una a $4.000, 2 por $7.000.
describe('Precios por cantidad (HU-29)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: string;
  let employee: string;
  let categoryId: number;
  let sizeS: number;
  let sizeM: number;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const as = (token: string, r: request.Test) =>
    r.set('Authorization', `Bearer ${token}`);
  const post = (token: string, path: string, body: object) =>
    as(token, http().post(path)).send(body);
  const patch = (token: string, id: number, body: object) =>
    as(token, http().patch(`/api/products/${id}`)).send(body);
  const get = (token: string, path: string) => as(token, http().get(path));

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
    const size = (label: string) =>
      prisma.size.findFirstOrThrow({ where: { label } });
    sizeS = (await size('S')).id;
    sizeM = (await size('M')).id;
  });

  const body = (code: string, extra: object = {}) => ({
    code,
    name: `Prenda ${code}`,
    categoryId,
    cashPrice: 4000,
    variants: [
      { sizeId: sizeS, stock: 10 },
      { sizeId: sizeM, stock: 10 },
    ],
    ...extra,
  });
  const product = async (code: string, extra: object = {}) =>
    (await post(owner, '/api/products', body(code, extra)).expect(201))
      .body as ProductBody;
  const DOS = { quantity: 2, totalPrice: 7000 };
  const TRES = { quantity: 3, totalPrice: 10000 };
  const history = async (id: number) =>
    (await get(owner, `/api/products/${id}/price-history`).expect(200))
      .body as { quantityPrices: object[] }[];

  describe('CA-29.5: cargar, cambiar y quitar', () => {
    it('el alta los guarda ordenados, los ven las dos y quedan en el historial', async () => {
      const p = await product('A-1', { quantityPrices: [TRES, DOS] });
      expect(p.quantityPrices).toEqual([DOS, TRES]);
      for (const token of [owner, employee]) {
        const one = await get(token, `/api/products/${p.id}`).expect(200);
        expect(one.body.quantityPrices).toEqual([DOS, TRES]);
        const list = await get(token, '/api/products').expect(200);
        expect(list.body.items[0].quantityPrices).toEqual([DOS, TRES]);
      }
      expect((await history(p.id)).map((h) => h.quantityPrices)).toEqual([
        [DOS, TRES],
      ]);
    });

    it('sin mandarlos, queda en [] y se cobra como siempre', async () => {
      const p = await product('A-1');
      expect(p.quantityPrices).toEqual([]);
      const res = await post(employee, '/api/sales/preview', {
        items: [{ variantId: p.variants[0].id, quantity: 2 }],
        priceList: 'CASH',
      }).expect(200);
      expect(res.body.total).toBe(8000);
    });

    it('el PATCH reemplaza la lista entera, [] los quita y cada cambio deja su fila', async () => {
      const p = await product('A-1', { quantityPrices: [DOS] });
      const changed = await patch(owner, p.id, {
        quantityPrices: [TRES],
      }).expect(200);
      expect(changed.body.quantityPrices).toEqual([TRES]);
      const removed = await patch(owner, p.id, { quantityPrices: [] }).expect(
        200,
      );
      expect(removed.body.quantityPrices).toEqual([]);
      expect((await history(p.id)).map((h) => h.quantityPrices)).toEqual([
        [],
        [TRES],
        [DOS],
      ]);
    });

    it('cambiar solo el monto de una cantidad deja su fila', async () => {
      const p = await product('A-1', { quantityPrices: [DOS] });
      const nuevo = { quantity: 2, totalPrice: 7500.5 };
      const res = await patch(owner, p.id, { quantityPrices: [nuevo] });
      expect(res.body.quantityPrices).toEqual([nuevo]);
      expect(await history(p.id)).toHaveLength(2);
    });

    it('si no vienen, no cambian; mandar los mismos no agrega fila', async () => {
      const p = await product('A-1', { quantityPrices: [DOS, TRES] });
      const same = await patch(owner, p.id, {
        name: 'Otro nombre',
        quantityPrices: [TRES, DOS],
      }).expect(200);
      expect(same.body.quantityPrices).toEqual([DOS, TRES]);
      expect(await history(p.id)).toHaveLength(1);

      const price = await patch(owner, p.id, { cashPrice: 4500 }).expect(200);
      expect(price.body.quantityPrices).toEqual([DOS, TRES]);
      expect((await history(p.id))[0].quantityPrices).toEqual([DOS, TRES]);
    });

    it('la misma cantidad dos veces: 400 DUPLICATE_QUANTITY_PRICE y no se guarda nada', async () => {
      const quantityPrices = [DOS, { quantity: 2, totalPrice: 6000 }];
      const message = 'Hay dos precios para la misma cantidad';
      expectError(
        await post(owner, '/api/products', body('A-1', { quantityPrices })),
        400,
        'DUPLICATE_QUANTITY_PRICE',
        message,
      );
      expect(await prisma.product.count()).toBe(0);

      const p = await product('A-2', { quantityPrices: [DOS] });
      expectError(
        await patch(owner, p.id, { cashPrice: 1, quantityPrices }),
        400,
        'DUPLICATE_QUANTITY_PRICE',
        message,
      );
      const still = await get(owner, `/api/products/${p.id}`);
      expect(still.body).toMatchObject({
        cashPrice: 4000,
        quantityPrices: [DOS],
      });
    });

    it('valores fuera de las reglas o null: VALIDATION_ERROR', async () => {
      const p = await product('A-1');
      const bad = [
        null,
        'x',
        [null],
        [{ quantity: 1, totalPrice: 100 }],
        [{ quantity: 100, totalPrice: 100 }],
        [{ quantity: 2.5, totalPrice: 100 }],
        [{ quantity: 2, totalPrice: 0 }],
        [{ quantity: 2, totalPrice: 100.123 }],
        [{ quantity: 2 }],
        [{ ...DOS, otro: 1 }],
        Array.from({ length: 11 }, (_, i) => ({
          quantity: i + 2,
          totalPrice: 100,
        })),
      ];
      for (const quantityPrices of bad) {
        expectError(
          await patch(owner, p.id, { quantityPrices }),
          400,
          'VALIDATION_ERROR',
        );
        expectError(
          await post(owner, '/api/products', body('B-1', { quantityPrices })),
          400,
          'VALIDATION_ERROR',
        );
      }
    });

    it('acepta los límites: 10 precios, cantidad 99', async () => {
      const quantityPrices = Array.from({ length: 10 }, (_, i) => ({
        quantity: 90 + i,
        totalPrice: 1000 + i,
      }));
      const p = await product('A-1', { quantityPrices });
      expect(p.quantityPrices).toEqual(quantityPrices);
    });

    it('la empleada no los edita: 403', async () => {
      const p = await product('A-1');
      expectError(
        await patch(employee, p.id, { quantityPrices: [DOS] }),
        403,
        'FORBIDDEN',
      );
      expect(await prisma.productQuantityPrice.count()).toBe(0);
    });

    it('la base no acepta cantidad 1 ni total 0', async () => {
      const { id: productId } = await product('A-1');
      for (const data of [
        { productId, quantity: 1, totalPrice: 100 },
        { productId, quantity: 2, totalPrice: 0 },
      ]) {
        await expect(
          prisma.productQuantityPrice.create({ data }),
        ).rejects.toThrow();
      }
    });
  });

  describe('CA-29.6 y CA-29.7: vender', () => {
    /** Preview y venta con los mismos ítems: tienen que cobrar lo mismo. */
    async function sell(
      items: { variantId: number; quantity: number }[],
      total: number,
      payment: object = { method: 'CASH' },
      priceList = 'CASH',
    ) {
      const preview = await post(employee, '/api/sales/preview', {
        items,
        priceList,
      }).expect(200);
      expect(preview.body.total).toBe(total);
      const sale = await post(employee, '/api/sales', {
        items,
        payments: [{ ...payment, amount: total }],
      }).expect(201);
      expect(sale.body.total).toBe(total);
      const lines = (b: {
        items: { unitPrice: number; lineTotal: number }[];
      }) => b.items.map((i) => [i.unitPrice, i.lineTotal]);
      expect(lines(sale.body)).toEqual(lines(preview.body));
      return lines(sale.body);
    }

    it('solo contado a $4.000 y 2 por $7.000: 1, 2 de distinto talle, 3 y 4', async () => {
      const p = await product('OF-1', {
        cashOnly: true,
        quantityPrices: [DOS],
      });
      const [s, m] = p.variants.map((v) => v.id);
      expect(await sell([{ variantId: s, quantity: 1 }], 4000)).toEqual([
        [4000, 4000],
      ]);
      expect(
        await sell(
          [
            { variantId: s, quantity: 1 },
            { variantId: m, quantity: 1 },
          ],
          7000,
          { method: 'TRANSFER' },
        ),
      ).toEqual([
        [3500, 3500],
        [3500, 3500],
      ]);
      expect(await sell([{ variantId: s, quantity: 3 }], 11000)).toEqual([
        [3666.67, 11000],
      ]);
      expect(
        await sell(
          [
            { variantId: m, quantity: 3 },
            { variantId: s, quantity: 1 },
          ],
          14000,
        ),
      ).toEqual([
        [3500, 10500],
        [3500, 3500],
      ]);
      // El stock baja por unidad, como siempre: S 10 - 1 - 1 - 3 - 1; M 10 - 1 - 3.
      const stocks = await prisma.productVariant.findMany({
        orderBy: { id: 'asc' },
        select: { id: true, stock: true },
      });
      expect(new Map(stocks.map((v) => [v.id, v.stock]))).toEqual(
        new Map([
          [s, 4],
          [m, 6],
        ]),
      );
    });

    it('con un precio cargado para 3, se cobra ese; y no toca las otras prendas', async () => {
      const p = await product('A-1', { quantityPrices: [DOS, TRES] });
      const otra = await product('B-1');
      const lines = await sell(
        [
          { variantId: p.variants[0].id, quantity: 2 },
          { variantId: otra.variants[0].id, quantity: 2 },
          { variantId: p.variants[1].id, quantity: 1 },
        ],
        18000,
      );
      // $10.000 entre 2 y 1: $6.666 y lo que falta.
      expect(lines).toEqual([
        [3333, 6666],
        [4000, 8000],
        [3334, 3334],
      ]);
    });

    it('un pago que no suma el total con el precio por cantidad se rechaza', async () => {
      const p = await product('A-1', { quantityPrices: [DOS] });
      expectError(
        await post(employee, '/api/sales', {
          items: [{ variantId: p.variants[0].id, quantity: 2 }],
          payments: [{ method: 'CASH', amount: 8000 }],
        }),
        400,
        'PAYMENTS_TOTAL_MISMATCH',
      );
    });

    it('CA-29.7: con crédito va el precio tarjeta', async () => {
      const p = await product('A-1', {
        cardPrice: 5400,
        cardSurchargePct: 35,
        quantityPrices: [DOS],
      });
      expect(
        await sell(
          [{ variantId: p.variants[0].id, quantity: 2 }],
          10800,
          { method: 'CREDIT', installments: 3 },
          'CARD',
        ),
      ).toEqual([[5400, 10800]]);
    });

    it('RF-20: cambiarlos después no altera la venta', async () => {
      const p = await product('A-1', { quantityPrices: [DOS] });
      const sale = await post(owner, '/api/sales', {
        items: [{ variantId: p.variants[0].id, quantity: 2 }],
        payments: [{ method: 'DEBIT', amount: 7000 }],
      }).expect(201);
      await patch(owner, p.id, { quantityPrices: [] }).expect(200);
      const again = await get(owner, `/api/sales/${sale.body.id}`).expect(200);
      expect(again.body.total).toBe(7000);
      expect(again.body.items[0].lineTotal).toBe(7000);
    });
  });
});

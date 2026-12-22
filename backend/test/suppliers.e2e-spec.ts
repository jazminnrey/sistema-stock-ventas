import type { INestApplication } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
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
import { readXlsx } from './xlsx.js';

const CASH_ONLY_MESSAGE =
  'Una prenda solo contado no lleva precio tarjeta ni recargo';

function expectError(
  res: Response,
  status: number,
  code: ErrorCode,
  message?: string | string[],
) {
  expect({ status: res.status, code: res.body.code }).toEqual({ status, code });
  expect(res.body.statusCode).toBe(status);
  if (message !== undefined) expect(res.body.message).toEqual(message);
}

/** Supertest junta el cuerpo binario en un Buffer. */
const binary = (
  res: request.Response,
  cb: (err: Error | null, body: Buffer) => void,
) => {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

// HU-29: proveedor de cada prenda y prendas "solo contado" (RF-07, RF-11, RF-18; contrato S4 §3.10).
// Datos ficticios.
describe('Proveedor y prendas "solo contado" (HU-29)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: string;
  let employee: string;
  let categoryId: number;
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
  const patch = (token: string, path: string, body: object) =>
    as(token, http().patch(path)).send(body);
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
    sizeM = (await prisma.size.findFirstOrThrow({ where: { label: 'M' } })).id;
  });

  const supplier = async (name: string) =>
    (await post(owner, '/api/suppliers', { name }).expect(201)).body as {
      id: number;
      name: string;
    };

  /** Alta por la API, con un talle M y stock. */
  const product = async (code: string, extra: object = {}, stock = 5) =>
    (
      await post(owner, '/api/products', {
        code,
        name: `Prenda ${code}`,
        categoryId,
        cashPrice: 10000,
        variants: [{ sizeId: sizeM, stock }],
        ...extra,
      }).expect(201)
    ).body as {
      id: number;
      variants: { id: number }[];
      [key: string]: unknown;
    };

  describe('Proveedores (§3.10.1)', () => {
    it('la jefa crea proveedores; todas los ven ordenados por nombre', async () => {
      const b = await supplier('mayorista Sur');
      expect(b).toEqual({ id: expect.any(Number), name: 'mayorista Sur' });
      await supplier('Avellaneda Textil');
      await supplier('Zeta Modas');

      for (const token of [owner, employee]) {
        const res = await get(token, '/api/suppliers').expect(200);
        expect(res.body.map((s: { name: string }) => s.name)).toEqual([
          'Avellaneda Textil',
          'mayorista Sur',
          'Zeta Modas',
        ]);
      }
    });

    it('el nombre se guarda sin espacios de más y no se repite sin importar mayúsculas (§8 #25)', async () => {
      expect((await supplier('  Mayorista   X  ')).name).toBe('Mayorista X');
      expectError(
        await post(owner, '/api/suppliers', { name: 'mayorista  x ' }),
        409,
        'SUPPLIER_NAME_TAKEN',
        'Ya existe ese proveedor',
      );
      expect(await prisma.supplier.count()).toBe(1);
    });

    it('nombre vacío, largo o con campos de más: VALIDATION_ERROR', async () => {
      for (const body of [
        {},
        { name: '   ' },
        { name: 'x'.repeat(61) },
        { name: 'Ok', active: false },
      ]) {
        expectError(
          await post(owner, '/api/suppliers', body),
          400,
          'VALIDATION_ERROR',
        );
      }
      expect((await supplier('x'.repeat(60))).name).toHaveLength(60);
    });

    it('la empleada no crea proveedores; sin sesión, 401', async () => {
      expectError(
        await post(employee, '/api/suppliers', { name: 'Nuevo' }),
        403,
        'FORBIDDEN',
      );
      await http().get('/api/suppliers').expect(401);
      await http().post('/api/suppliers').send({ name: 'Nuevo' }).expect(401);
      expect(await prisma.supplier.count()).toBe(0);
    });

    it('un proveedor dado de baja no aparece en la lista', async () => {
      const s = await supplier('Viejo');
      await prisma.supplier.update({
        where: { id: s.id },
        data: { active: false },
      });
      expect((await get(owner, '/api/suppliers').expect(200)).body).toEqual([]);
    });
  });

  describe('CA-29.1: proveedor de la prenda, opcional', () => {
    it('alta con proveedor, sin proveedor y con null', async () => {
      const s = await supplier('Mayorista X');
      expect((await product('A-1', { supplierId: s.id })).supplier).toEqual(s);
      expect((await product('A-2')).supplier).toBeNull();
      expect((await product('A-3', { supplierId: null })).supplier).toBeNull();
    });

    it('la edición lo cambia y lo saca; cambiar solo el proveedor no toca el historial de precios', async () => {
      const x = await supplier('Mayorista X');
      const y = await supplier('Mayorista Y');
      const p = await product('A-1', { supplierId: x.id });

      const changed = await patch(owner, `/api/products/${p.id}`, {
        supplierId: y.id,
      }).expect(200);
      expect(changed.body.supplier).toEqual(y);
      const removed = await patch(owner, `/api/products/${p.id}`, {
        supplierId: null,
      }).expect(200);
      expect(removed.body.supplier).toBeNull();
      // Mandar otro campo sin supplierId no lo toca.
      await patch(owner, `/api/products/${p.id}`, { supplierId: x.id });
      const renamed = await patch(owner, `/api/products/${p.id}`, {
        name: 'Otro nombre',
      }).expect(200);
      expect(renamed.body.supplier).toEqual(x);

      expect(
        await prisma.productPriceHistory.count({ where: { productId: p.id } }),
      ).toBe(1);
    });

    it('proveedor inexistente o dado de baja: 400 SUPPLIER_NOT_FOUND, sin guardar nada', async () => {
      const s = await supplier('Viejo');
      await prisma.supplier.update({
        where: { id: s.id },
        data: { active: false },
      });
      for (const supplierId of [s.id, 9999]) {
        expectError(
          await post(owner, '/api/products', {
            code: 'A-1',
            name: 'Remera',
            categoryId,
            cashPrice: 10000,
            supplierId,
          }),
          400,
          'SUPPLIER_NOT_FOUND',
          'No existe ese proveedor',
        );
      }
      expect(await prisma.product.count()).toBe(0);

      const p = await product('A-2');
      expectError(
        await patch(owner, `/api/products/${p.id}`, { supplierId: s.id }),
        400,
        'SUPPLIER_NOT_FOUND',
        'No existe ese proveedor',
      );
    });

    it('supplierId que no es un entero positivo: VALIDATION_ERROR', async () => {
      for (const supplierId of [0, -1, 1.5, 'uno']) {
        expectError(
          await post(owner, '/api/products', {
            code: 'A-1',
            name: 'Remera',
            categoryId,
            cashPrice: 10000,
            supplierId,
          }),
          400,
          'VALIDATION_ERROR',
        );
      }
    });

    it('la empleada ve el proveedor de la prenda', async () => {
      const s = await supplier('Mayorista X');
      const p = await product('A-1', { supplierId: s.id });
      const res = await get(employee, `/api/products/${p.id}`).expect(200);
      expect(res.body.supplier).toEqual(s);
    });
  });

  describe('CA-29.2: filtrar el stock por proveedor', () => {
    it('por proveedor, "Sin proveedor" y los dos juntos, para las dos usuarias', async () => {
      const x = await supplier('Mayorista X');
      const y = await supplier('Mayorista Y');
      await product('X-1', { supplierId: x.id });
      await product('X-2', { supplierId: x.id });
      await product('Y-1', { supplierId: y.id });
      await product('S-1');

      const codes = async (token: string, query: string) =>
        (await get(token, `/api/products?${query}`).expect(200)).body.items
          .map((p: { code: string }) => p.code)
          .sort();

      for (const token of [owner, employee]) {
        expect(await codes(token, `supplierId=${x.id}`)).toEqual([
          'X-1',
          'X-2',
        ]);
        expect(await codes(token, `supplierId=${y.id}`)).toEqual(['Y-1']);
        expect(await codes(token, 'noSupplier=true')).toEqual(['S-1']);
        expect(await codes(token, 'noSupplier=false')).toHaveLength(4);
        expect(
          await codes(token, `supplierId=${x.id}&noSupplier=true`),
        ).toEqual([]);
        expect(await codes(token, 'supplierId=9999')).toEqual([]);
      }
      const page = await get(
        owner,
        `/api/products?supplierId=${x.id}&pageSize=1`,
      ).expect(200);
      expect(page.body.total).toBe(2);
    });

    it('filtros mal escritos: VALIDATION_ERROR', async () => {
      for (const query of ['supplierId=abc', 'supplierId=0', 'noSupplier=si']) {
        expectError(
          await get(owner, `/api/products?${query}`),
          400,
          'VALIDATION_ERROR',
        );
      }
    });
  });

  describe('CA-29.3: prenda "solo contado"', () => {
    it('alta: sin precio tarjeta ni %, también para la empleada', async () => {
      const p = await product('OF-1', { cashOnly: true, promoPrice: 3500 });
      expect(p).toMatchObject({
        cashOnly: true,
        cashPrice: 10000,
        cardPrice: null,
        cardSurchargePct: null,
        promoPrice: 3500,
      });
      const res = await get(employee, `/api/products/${p.id}`).expect(200);
      expect(res.body).toMatchObject({ cashOnly: true, cardPrice: null });
      expect('cardSurchargePct' in res.body).toBe(false);

      const history = await get(
        owner,
        `/api/products/${p.id}/price-history`,
      ).expect(200);
      expect(history.body).toEqual([
        expect.objectContaining({
          cashPrice: 10000,
          cardPrice: null,
          cardSurchargePct: null,
        }),
      ]);
    });

    it('alta solo contado con precio tarjeta o %: 400, sin guardar nada', async () => {
      for (const extra of [{ cardPrice: 13500 }, { cardSurchargePct: 35 }]) {
        expectError(
          await post(owner, '/api/products', {
            code: 'OF-1',
            name: 'Oferta',
            categoryId,
            cashPrice: 3500,
            cashOnly: true,
            ...extra,
          }),
          400,
          'VALIDATION_ERROR',
          [CASH_ONLY_MESSAGE],
        );
      }
      expect(await prisma.product.count()).toBe(0);
    });

    it('cashOnly que no es booleano o null: VALIDATION_ERROR', async () => {
      for (const cashOnly of ['true', 1, null]) {
        expectError(
          await post(owner, '/api/products', {
            code: 'OF-1',
            name: 'Oferta',
            categoryId,
            cashPrice: 3500,
            cashOnly,
          }),
          400,
          'VALIDATION_ERROR',
        );
      }
    });

    it('pasar a solo contado y volver a común (§8 #28), con su historial', async () => {
      const p = await product('A-1', { cardSurchargePct: 28 });
      expect(p).toMatchObject({ cardPrice: 12800, cardSurchargePct: 28 });

      const toCashOnly = await patch(owner, `/api/products/${p.id}`, {
        cashOnly: true,
      }).expect(200);
      expect(toCashOnly.body).toMatchObject({
        cashOnly: true,
        cardPrice: null,
        cardSurchargePct: null,
      });

      // Un efectivo nuevo no le pone precio tarjeta.
      const cheaper = await patch(owner, `/api/products/${p.id}`, {
        cashPrice: 8000,
      }).expect(200);
      expect(cheaper.body).toMatchObject({ cashPrice: 8000, cardPrice: null });

      // Volver a común sin %: el del local (35%).
      const back = await patch(owner, `/api/products/${p.id}`, {
        cashOnly: false,
      }).expect(200);
      expect(back.body).toMatchObject({
        cashOnly: false,
        cardPrice: 10800,
        cardSurchargePct: 35,
      });

      // De nuevo solo contado y de vuelta con un % o con el precio escrito.
      await patch(owner, `/api/products/${p.id}`, { cashOnly: true });
      const withPct = await patch(owner, `/api/products/${p.id}`, {
        cashOnly: false,
        cardSurchargePct: 28,
      }).expect(200);
      expect(withPct.body).toMatchObject({
        cardPrice: 10240,
        cardSurchargePct: 28,
      });
      await patch(owner, `/api/products/${p.id}`, { cashOnly: true });
      const withPrice = await patch(owner, `/api/products/${p.id}`, {
        cashOnly: false,
        cardPrice: 11000,
      }).expect(200);
      expect(withPrice.body).toMatchObject({
        cardPrice: 11000,
        cardSurchargePct: 35,
      });

      const history = await get(
        owner,
        `/api/products/${p.id}/price-history`,
      ).expect(200);
      expect(
        history.body
          .map((h: { cardPrice: number | null }) => h.cardPrice)
          .reverse(),
      ).toEqual([12800, null, null, 10800, null, 10240, null, 11000]);
    });

    it('a una prenda solo contado no se le manda precio tarjeta ni % sin volverla común', async () => {
      const p = await product('OF-1', { cashOnly: true });
      for (const body of [
        { cardPrice: 5000 },
        { cardSurchargePct: 28 },
        { cashOnly: true, cardPrice: 5000 },
      ]) {
        expectError(
          await patch(owner, `/api/products/${p.id}`, body),
          400,
          'VALIDATION_ERROR',
          [CASH_ONLY_MESSAGE],
        );
      }
      const still = await get(owner, `/api/products/${p.id}`).expect(200);
      expect(still.body).toMatchObject({ cashOnly: true, cardPrice: null });
    });

    it('la empleada no marca ni edita prendas', async () => {
      const p = await product('A-1');
      expectError(
        await patch(employee, `/api/products/${p.id}`, { cashOnly: true }),
        403,
        'FORBIDDEN',
      );
    });

    it('la base no deja una prenda solo contado con precio tarjeta ni una común sin él', async () => {
      const common = await product('A-1');
      await expect(
        prisma.product.update({
          where: { id: common.id },
          data: { cardPrice: null, cardSurchargePct: null },
        }),
      ).rejects.toThrow();
      await expect(
        prisma.product.update({
          where: { id: common.id },
          data: { cashOnly: true },
        }),
      ).rejects.toThrow();
      await expect(
        prisma.product.update({
          where: { id: common.id },
          data: { cardSurchargePct: null },
        }),
      ).rejects.toThrow();
    });
  });

  describe('CA-29.4 y CA-29.5: ventas con prendas "solo contado"', () => {
    let oferta: { id: number; variants: { id: number }[] };
    let remera: { id: number; variants: { id: number }[] };

    beforeEach(async () => {
      // Ejemplo del plan: $3.500 cada una, 2 por $7.000 (montos ficticios para la prueba).
      oferta = await product(
        'OF-1',
        {
          name: 'Oferta liquidación',
          cashOnly: true,
          cashPrice: 4000,
          promoPrice: 3500,
        },
        10,
      );
      remera = await product('A-1', { cardSurchargePct: 35 }, 10);
    });

    const sale = (token: string, payments: object[], items?: object[]) =>
      post(token, '/api/sales', {
        items: items ?? [
          { variantId: remera.variants[0].id, quantity: 1 },
          { variantId: oferta.variants[0].id, quantity: 2 },
        ],
        payments,
      });

    async function nothingSaved() {
      expect(await prisma.sale.count()).toBe(0);
      expect(await prisma.salePayment.count()).toBe(0);
      const stocks = await prisma.productVariant.findMany({
        select: { stock: true },
      });
      expect(stocks.every((s) => s.stock === 10)).toBe(true);
    }

    it('con crédito, solo o en pago mixto: 400 CASH_ONLY_ITEM y no se guarda nada', async () => {
      const message =
        'Oferta liquidación es solo contado: se paga con efectivo o QR';
      for (const token of [owner, employee]) {
        expectError(
          await sale(token, [
            { method: 'CREDIT', amount: 13500 + 7000, installments: 1 },
          ]),
          400,
          'CASH_ONLY_ITEM',
          message,
        );
        expectError(
          await sale(token, [
            { method: 'CASH', amount: 7000 },
            { method: 'CREDIT', amount: 13500, installments: 3 },
          ]),
          400,
          'CASH_ONLY_ITEM',
          message,
        );
      }
      await nothingSaved();
    });

    it('con débito o transferencia, solos o en pago mixto: 400 y no se guarda nada (S4 §3.11.1)', async () => {
      for (const method of ['DEBIT', 'TRANSFER']) {
        for (const payments of [
          [{ method, amount: 17000 }],
          [
            { method: 'CASH', amount: 7000 },
            { method, amount: 10000 },
          ],
        ]) {
          expectError(
            await sale(employee, payments),
            400,
            'CASH_ONLY_ITEM',
            'Oferta liquidación es solo contado: se paga con efectivo o QR',
          );
        }
      }
      await nothingSaved();
    });

    it('con efectivo y QR juntos se vende', async () => {
      const res = await sale(employee, [
        { method: 'CASH', amount: 7000 },
        { method: 'QR', amount: 10000 },
      ]).expect(201);
      expect(res.body.total).toBe(17000);
    });

    it('va antes que el control de stock (S4 §3.10.3)', async () => {
      expectError(
        await sale(
          owner,
          [{ method: 'CREDIT', amount: 1, installments: 1 }],
          [{ variantId: oferta.variants[0].id, quantity: 99 }],
        ),
        400,
        'CASH_ONLY_ITEM',
      );
    });

    it.each(['CASH', 'QR'])(
      'con %s se vende, a precio efectivo y con la promo (CA-29.5)',
      async (method) => {
        const res = await sale(employee, [
          { method, amount: 10000 + 7000 },
        ]).expect(201);
        expect(res.body.priceList).toBe('CASH');
        expect(res.body.total).toBe(17000);
        const line = res.body.items.find(
          (i: { variantId: number }) => i.variantId === oferta.variants[0].id,
        );
        expect(line).toMatchObject({
          unitPrice: 3500,
          quantity: 2,
          lineTotal: 7000,
        });
      },
    );

    it.each(['DEBIT', 'TRANSFER'])(
      'la prenda común sigue aceptando %s',
      async (method) => {
        await sale(
          owner,
          [{ method, amount: 10000 }],
          [{ variantId: remera.variants[0].id, quantity: 1 }],
        ).expect(201);
      },
    );

    it('la prenda común sigue aceptando crédito', async () => {
      const res = await sale(
        owner,
        [{ method: 'CREDIT', amount: 13500, installments: 3 }],
        [{ variantId: remera.variants[0].id, quantity: 1 }],
      ).expect(201);
      expect(res.body.priceList).toBe('CARD');
    });

    it('preview: con CARD da CASH_ONLY_ITEM y con CASH calcula la promo (§8 #29)', async () => {
      const items = [{ variantId: oferta.variants[0].id, quantity: 2 }];
      expectError(
        await post(employee, '/api/sales/preview', {
          items,
          priceList: 'CARD',
        }),
        400,
        'CASH_ONLY_ITEM',
        'Oferta liquidación es solo contado: se paga con efectivo o QR',
      );
      const res = await post(employee, '/api/sales/preview', {
        items,
        priceList: 'CASH',
      }).expect(200);
      expect(res.body.total).toBe(7000);
    });
  });

  describe('Exportar prendas (§3.10.4)', () => {
    it('precio tarjeta y % vacíos en las prendas solo contado', async () => {
      await product('OF-1', { cashOnly: true, promoPrice: 3500 });
      await product('A-1', { cardSurchargePct: 35 });
      const res = await get(owner, '/api/exports/products.xlsx')
        .buffer(true)
        .parse(binary)
        .expect(200);
      const { rows } = readXlsx(res.body as Buffer);
      const byCode = new Map(rows.slice(1).map((r) => [r[0], r]));
      // Precio efectivo, tarjeta, promo y % recargo.
      expect(byCode.get('OF-1')?.slice(7, 11)).toEqual([
        10000,
        null,
        3500,
        null,
      ]);
      expect(byCode.get('A-1')?.slice(7, 11)).toEqual([10000, 13500, null, 35]);
    });
  });

  it('las prendas que ya existían quedan comunes y sin proveedor', async () => {
    // Una prenda creada sin los campos nuevos (como las de antes de la migración).
    const p = await prisma.product.create({
      data: {
        code: 'VIEJA-1',
        name: 'Prenda vieja',
        categoryId,
        cashPrice: new Prisma.Decimal(10000),
        cardPrice: new Prisma.Decimal(13500),
        cardSurchargePct: new Prisma.Decimal(35),
      },
    });
    const res = await get(owner, `/api/products/${p.id}`).expect(200);
    expect(res.body).toMatchObject({ cashOnly: false, supplier: null });
  });
});

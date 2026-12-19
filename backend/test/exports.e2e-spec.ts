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
import { excelSerial, readXlsx } from './xlsx.js';

const XLSX_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Supertest junta el cuerpo binario en un Buffer. */
const binary = (
  res: request.Response,
  cb: (err: Error | null, body: Buffer) => void,
) => {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

// HU-13: exportar a Excel (RF-41; contrato S4 §3.6, en .xlsx por decisión de jazmin).
describe('Exportar a Excel (HU-13)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: string;
  let employee: string;
  let sizeM: number;
  let sizeS: number;
  let categoryId: number;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const download = (token: string, path: string) =>
    http()
      .get(path)
      .set('Authorization', `Bearer ${token}`)
      .buffer(true)
      .parse(binary);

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
    sizeM = (await prisma.size.findFirstOrThrow({ where: { label: 'M' } })).id;
    sizeS = (await prisma.size.findFirstOrThrow({ where: { label: 'S' } })).id;
    categoryId = (await prisma.category.create({ data: { name: 'Remeras' } }))
      .id;
  });

  /** Prenda ficticia; los talles se crean en el orden dado. */
  async function product(
    code: string,
    variants: {
      sizeId: number;
      color: string;
      stock: number;
      active?: boolean;
    }[],
    extra: object = {},
  ) {
    return prisma.product.create({
      data: {
        code,
        name: `Prenda ${code}`,
        categoryId,
        cost: 5000,
        cashPrice: 10000,
        cardPrice: 13500,
        cardSurchargePct: 35,
        ...extra,
        variants: { create: variants },
      },
      include: { variants: true },
    });
  }

  describe('GET /exports/products.xlsx (CA-13.4, CA-13.7)', () => {
    it('la jefa baja prendas y stock, con costo y recargo, ordenado por código, talle y color', async () => {
      // B-02 se crea primero pero va segunda; en A-01 el M se crea antes que el S pero va después.
      await product('B-02', [], {
        active: false,
        cost: null,
        promoPrice: 9000,
      });
      await product('A-01', [
        { sizeId: sizeM, color: 'Negro', stock: 3 },
        { sizeId: sizeS, color: 'Rojo', stock: 0, active: false },
        { sizeId: sizeS, color: 'Azul', stock: 1 },
      ]);

      const res = await download(owner, '/api/exports/products.xlsx').expect(
        200,
      );
      expect(res.headers['content-type']).toBe(XLSX_TYPE);
      const today = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Argentina/Buenos_Aires',
      }).format(new Date());
      expect(res.headers['content-disposition']).toBe(
        `attachment; filename="prendas-y-stock-${today}.xlsx"`,
      );

      const { sheet, rows } = readXlsx(res.body as Buffer);
      expect(sheet).toBe('Prendas y stock');
      expect(rows).toEqual([
        [
          'Código',
          'Prenda',
          'Categoría',
          'Talle',
          'Color',
          'Stock',
          'Costo',
          'Precio efectivo',
          'Precio tarjeta',
          'Precio promo',
          '% recargo',
          'Prenda activa',
          'Talle activo',
        ],
        [
          'A-01',
          'Prenda A-01',
          'Remeras',
          'S',
          'Azul',
          1,
          5000,
          10000,
          13500,
          null,
          35,
          'Sí',
          'Sí',
        ],
        [
          'A-01',
          'Prenda A-01',
          'Remeras',
          'S',
          'Rojo',
          0,
          5000,
          10000,
          13500,
          null,
          35,
          'Sí',
          'No',
        ],
        [
          'A-01',
          'Prenda A-01',
          'Remeras',
          'M',
          'Negro',
          3,
          5000,
          10000,
          13500,
          null,
          35,
          'Sí',
          'Sí',
        ],
        // Sin talles: una fila sin talle ni color, stock 0; dada de baja y sin costo.
        [
          'B-02',
          'Prenda B-02',
          'Remeras',
          null,
          null,
          0,
          null,
          10000,
          13500,
          9000,
          35,
          'No',
        ],
      ]);
    });

    it('la empleada no exporta: 403 (CA-13.5); sin sesión: 401', async () => {
      const res = await download(employee, '/api/exports/products.xlsx').expect(
        403,
      );
      expect(JSON.parse((res.body as Buffer).toString())).toMatchObject({
        statusCode: 403,
        code: 'FORBIDDEN',
      });
      await http().get('/api/exports/products.xlsx').expect(401);
    });
  });

  describe('GET /exports/sales.xlsx (CA-13.4, CA-13.5)', () => {
    async function sell(token: string, body: object, at: string) {
      const res = await http()
        .post('/api/sales')
        .set('Authorization', `Bearer ${token}`)
        .send(body)
        .expect(201);
      await prisma.sale.update({
        where: { id: res.body.id },
        data: { createdAt: new Date(at) },
      });
      return res.body.id as number;
    }

    it('una fila por línea, de la más vieja a la más nueva, con las anuladas', async () => {
      const p = await product('A-01', [
        { sizeId: sizeM, color: 'Negro', stock: 10 },
        { sizeId: sizeS, color: '', stock: 10 },
      ]);
      // Prisma no garantiza el orden de las variantes incluidas: se buscan por color.
      const m = p.variants.find((v) => v.color === 'Negro')!;
      const s = p.variants.find((v) => v.color === '')!;
      // 18/12 20:55 en Argentina (23:55 UTC): mixto, en Córdoba, con dos líneas y nota.
      const mixed = await sell(
        employee,
        {
          channel: 'CORDOBA',
          notes: 'Envío por correo',
          items: [
            { variantId: m.id, quantity: 1 },
            { variantId: s.id, quantity: 1 },
          ],
          payments: [
            { method: 'CASH', amount: 5000 },
            { method: 'CREDIT', amount: 22000, installments: 3 },
          ],
        },
        '2026-12-18T23:55:00Z',
      );
      // 01/12 00:10 en Argentina: la primera del rango; después se anula.
      const first = await sell(
        owner,
        {
          items: [{ variantId: m.id, quantity: 2 }],
          payments: [{ method: 'CREDIT', amount: 27000, installments: 1 }],
        },
        '2026-12-01T03:10:00Z',
      );
      await http()
        .post(`/api/sales/${first}/void`)
        .set('Authorization', `Bearer ${owner}`)
        .send({ reason: 'Cambio de talle' })
        .expect(200);
      // 30/11 en Argentina y 19/12 en Argentina: afuera del rango.
      await sell(
        owner,
        {
          items: [{ variantId: m.id, quantity: 1 }],
          payments: [{ method: 'QR', amount: 10000 }],
        },
        '2026-12-01T02:59:00Z',
      );
      await sell(
        owner,
        {
          items: [{ variantId: m.id, quantity: 1 }],
          payments: [{ method: 'QR', amount: 10000 }],
        },
        '2026-12-19T03:00:00Z',
      );

      const res = await download(
        owner,
        '/api/exports/sales.xlsx?from=2026-12-01&to=2026-12-18',
      ).expect(200);
      expect(res.headers['content-type']).toBe(XLSX_TYPE);
      expect(res.headers['content-disposition']).toBe(
        'attachment; filename="ventas-2026-12-01-al-2026-12-18.xlsx"',
      );
      const { sheet, rows } = readXlsx(res.body as Buffer);
      expect(sheet).toBe('Ventas');
      expect(rows[0]).toEqual([
        'Venta N°',
        'Fecha',
        'Vendedora',
        'Dónde',
        'Estado',
        'Código',
        'Prenda',
        'Talle',
        'Color',
        'Cantidad',
        'Precio',
        'Total línea',
        'Total venta',
        'Pagos',
        'Nota',
        'Motivo de anulación',
      ]);
      const near = (v: unknown, expected: number) =>
        expect(Math.abs((v as number) - expected)).toBeLessThan(1e-6);
      expect(rows).toHaveLength(4);

      const [, voided, line1, line2] = rows;
      expect(voided[0]).toBe(first);
      near(voided[1], excelSerial(2026, 12, 1, 0, 10));
      expect(voided.slice(2)).toEqual([
        'jefa',
        'Local',
        'Anulada',
        'A-01',
        'Prenda A-01',
        'M',
        'Negro',
        2,
        13500,
        27000,
        27000,
        'Crédito 1 cuota $ 27.000',
        null,
        'Cambio de talle',
      ]);

      expect(line1[0]).toBe(mixed);
      near(line1[1], excelSerial(2026, 12, 18, 20, 55));
      expect(line1.slice(2)).toEqual([
        'zoe',
        'Córdoba',
        'Completada',
        'A-01',
        'Prenda A-01',
        'M',
        'Negro',
        1,
        13500,
        13500,
        27000,
        'Efectivo $ 5.000 + Crédito 3 cuotas $ 22.000',
        'Envío por correo',
      ]);
      // Segunda línea de la misma venta: sin color.
      expect(line2[0]).toBe(mixed);
      expect(line2.slice(7, 9)).toEqual(['S', null]);
    });

    it('rango sin ventas: solo el encabezado', async () => {
      const res = await download(
        owner,
        '/api/exports/sales.xlsx?from=2026-12-01&to=2026-12-01',
      ).expect(200);
      expect(readXlsx(res.body as Buffer).rows).toHaveLength(1);
    });

    it.each([
      ['sin fechas', '', 'Elegí las fechas desde y hasta'],
      ['sin hasta', '?from=2026-12-01', 'Elegí las fechas desde y hasta'],
      [
        'desde posterior a hasta',
        '?from=2026-12-18&to=2026-12-01',
        'La fecha desde no puede ser posterior a la fecha hasta',
      ],
      [
        'más de 366 días',
        '?from=2025-12-01&to=2026-12-18',
        'El rango puede ser de hasta 366 días',
      ],
      [
        'fecha mal escrita',
        '?from=01/12/2026&to=2026-12-18',
        'La fecha tiene que tener el formato aaaa-mm-dd',
      ],
    ])('%s: 400 VALIDATION_ERROR', async (_, query, message) => {
      const res = await download(
        owner,
        `/api/exports/sales.xlsx${query}`,
      ).expect(400);
      expect(JSON.parse((res.body as Buffer).toString())).toEqual({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: [message],
      });
    });

    it('la empleada no exporta: 403 (CA-13.5)', async () => {
      await download(
        employee,
        '/api/exports/sales.xlsx?from=2026-12-01&to=2026-12-18',
      ).expect(403);
    });
  });
});

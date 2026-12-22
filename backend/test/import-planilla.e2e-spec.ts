import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import type { INestApplication } from '@nestjs/common';
import { SizeKind, StockMovementType, UserRole } from '@prisma/client';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import {
  IMPORT_REASON,
  ImportError,
  type ImportOptions,
  runImport,
  SKIP,
} from '../prisma/import-planilla.js';
import {
  createTestApp,
  createUser,
  PASSWORD,
  resetDatabase,
  seedCatalog,
} from './e2e-app.js';

// HU-16: talle "Sin talle" e importación de la planilla (RF-15; contrato S4 §3.7, §3.8, §8 #14 a #21 y
// #34 a #40). Solo con CSV ficticios (CA-16.6).
const fixture = (name: string) =>
  fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const SHEET = fixture('planilla-ficticia.csv');
const CATEGORIES = fixture('categorias-ficticias.csv');

describe('Importar la planilla (HU-16)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: string;
  let ownerId: number;
  let remerasId: number;
  let unassignedSizeId: number;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const as = (token: string) => (req: request.Test) =>
    req.set('Authorization', `Bearer ${token}`);

  async function login(username: string) {
    const res = await http()
      .post('/api/auth/login')
      .send({ username, password: PASSWORD });
    return res.body.accessToken as string;
  }

  const options = (extra: Partial<ImportOptions> = {}): ImportOptions => ({
    file: SHEET,
    categories: CATEGORIES,
    user: 'jefa',
    skip: [],
    cashOnly: [],
    apply: false,
    ...extra,
  });

  /** Lo que hay en la base, para ver que una prueba o un error no guardaron nada. */
  async function counts() {
    const [products, variants, movements, history, categories, suppliers] =
      await Promise.all([
        prisma.product.count(),
        prisma.productVariant.count(),
        prisma.stockMovement.count(),
        prisma.productPriceHistory.count(),
        prisma.category.count(),
        prisma.supplier.count(),
      ]);
    return { products, variants, movements, history, categories, suppliers };
  }

  beforeEach(async () => {
    await resetDatabase(prisma);
    await seedCatalog(prisma);
    ownerId = (await createUser(prisma, 'jefa', UserRole.OWNER)).id;
    await createUser(prisma, 'empleada', UserRole.EMPLOYEE);
    // Ya existe con otras mayúsculas: la importación la usa en vez de crear "Remeras" (§8 #38).
    remerasId = (await prisma.category.create({ data: { name: 'remeras' } }))
      .id;
    // Un código que ya está en la app, cargado en minúsculas: la fila se saltea (§8 #15).
    await prisma.product.create({
      data: {
        code: 'cb04-03',
        name: 'Jean ya cargado',
        categoryId: remerasId,
        cashPrice: 1000,
        cardPrice: 1350,
        cardSurchargePct: 35,
      },
    });
    unassignedSizeId = (await prisma.size.findFirstOrThrow({
      where: { kind: SizeKind.UNASSIGNED },
    }))!.id;
    owner = await login('jefa');
  });

  describe('talle "Sin talle" (RF-15.1, CA-16.3)', () => {
    it('GET /sizes lo devuelve al final', async () => {
      const res = await as(owner)(http().get('/api/sizes')).expect(200);
      expect(res.body.at(-1)).toEqual({
        id: unassignedSizeId,
        label: 'Sin talle',
        kind: 'UNASSIGNED',
        sortOrder: 1000,
      });
    });

    it('el alta de prenda y la de talle no lo aceptan', async () => {
      const before = await counts();
      let res = await as(owner)(http().post('/api/products'))
        .send({
          code: 'NUEVA-1',
          name: 'Remera nueva',
          categoryId: remerasId,
          cashPrice: 1000,
          variants: [{ sizeId: unassignedSizeId, stock: 1 }],
        })
        .expect(400);
      expect(res.body).toEqual({
        statusCode: 400,
        code: 'UNASSIGNED_SIZE_NOT_ALLOWED',
        message:
          'El talle Sin talle es solo para el stock que vino de la planilla',
      });
      expect(await counts()).toEqual(before);

      const product = await prisma.product.findFirstOrThrow();
      res = await as(owner)(http().post(`/api/products/${product.id}/variants`))
        .send({ sizeId: unassignedSizeId, stock: 1 })
        .expect(400);
      expect(res.body.code).toBe('UNASSIGNED_SIZE_NOT_ALLOWED');
      expect(await counts()).toEqual(before);
    });

    it('una variante importada se ve en Stock, se vende, se anula y se ajusta', async () => {
      await runImport(prisma, options({ apply: true }));
      const employee = await login('empleada');
      const variant = await prisma.productVariant.findFirstOrThrow({
        where: { product: { code: 'CB01-01' } },
      });

      let res = await as(employee)(
        http().get(`/api/products?sizeId=${unassignedSizeId}&pageSize=100`),
      ).expect(200);
      expect(res.body.items.map((p: { code: string }) => p.code)).toContain(
        'CB01-01',
      );

      res = await as(employee)(http().post('/api/sales'))
        .send({
          items: [{ variantId: variant.id, quantity: 2 }],
          payments: [{ method: 'CASH', amount: 20000 }],
        })
        .expect(201);
      const saleId = res.body.id as number;
      await as(owner)(http().post(`/api/sales/${saleId}/void`))
        .send({ reason: 'Prueba' })
        .expect(200);
      await as(owner)(http().post('/api/stock-movements'))
        .send({
          type: 'ADJUSTMENT',
          reason: 'Conteo',
          items: [{ variantId: variant.id, quantity: -1 }],
        })
        .expect(201);

      const movements = await prisma.stockMovement.findMany({
        where: { variantId: variant.id },
        orderBy: { id: 'asc' },
      });
      expect(movements.map((m) => [m.type, m.quantity, m.stockAfter])).toEqual([
        [StockMovementType.INITIAL_LOAD, 3, 3],
        [StockMovementType.SALE, -2, 1],
        [StockMovementType.SALE_VOID, 2, 3],
        [StockMovementType.ADJUSTMENT, -1, 2],
      ]);
    });
  });

  describe('prueba sin --apply (CA-16.4)', () => {
    it('no guarda nada y lista lo que se saltea y por qué', async () => {
      const before = await counts();
      const report = await runImport(prisma, options());
      expect(await counts()).toEqual(before);

      expect(report).toMatchObject({
        applied: false,
        products: 7,
        units: 31,
        newCategories: ['Jeans', 'Ofertas', 'Conjuntos', 'Pantalón morley'],
        suppliers: [
          { name: 'Mayorista Dos', products: 1, isNew: true },
          { name: 'Proveedor Uno', products: 2, isNew: true },
        ],
      });
      expect(
        report.skipped.map((s) => [s.row, s.code, s.reason, s.detail]),
      ).toEqual([
        [8, 'CB01-03', SKIP.noStock, undefined],
        [9, 'CB01-04', SKIP.noStock, undefined],
        [10, 'CB12-01', SKIP.noImport, 'grupo 12'],
        [11, 'CB99-01', SKIP.noCategory, 'grupo 99'],
        [12, 'CB01-01', SKIP.repeated, 'ya está en la fila 4'],
        [13, 'CB01-05', SKIP.noCashPrice, undefined],
        [14, 'CB01-06', SKIP.badAmount, 'PRECIO EFECTIVO "12,5,0"'],
        [15, 'CB01-07', SKIP.badQuantity, '"2,5"'],
        [17, 'XX-01', SKIP.noGroup, undefined],
        [18, 'CB01-08', SKIP.surchargeOutOfRange, '-50%'],
        [22, 'CB04-03', SKIP.exists, undefined],
      ]);
      expect(report.warnings.map((w) => [w.row, w.message])).toEqual([
        [6, 'Sin precio tarjeta: se calcula con 35% ($ 16.400)'],
        [19, 'Proveedor "123" es solo un número: entra sin proveedor'],
        [19, 'Costo ($ 20.000) mayor que el efectivo ($ 15.000)'],
        [21, 'Promo ($ 10.000) mayor o igual al efectivo ($ 10.000)'],
        [21, 'Costo ($ 100) menor al 5% del efectivo ($ 10.000)'],
      ]);
    });

    it('detecta el separador ";"', async () => {
      const report = await runImport(
        prisma,
        options({ file: fixture('planilla-punto-y-coma.csv') }),
      );
      expect(report).toMatchObject({ products: 2, units: 3, skipped: [] });
    });

    it('termina con error si los encabezados no son los de la planilla', async () => {
      await expect(
        runImport(
          prisma,
          options({ file: fixture('planilla-encabezado-malo.csv') }),
        ),
      ).rejects.toThrow(ImportError);
    });
  });

  describe('con --apply (CA-16.1, CA-16.2, CA-16.5)', () => {
    it('carga prendas, precios, costo, proveedor y el stock en "Sin talle"', async () => {
      const report = await runImport(prisma, options({ apply: true }));
      expect(report).toMatchObject({ applied: true, products: 7, units: 31 });

      const products = await prisma.product.findMany({
        where: { code: { not: 'cb04-03' } },
        include: {
          category: true,
          supplier: true,
          variants: { include: { size: true, stockMovements: true } },
          priceHistory: true,
        },
        orderBy: { id: 'asc' },
      });
      const view = products.map((p) => ({
        code: p.code,
        name: p.name,
        category: p.category.name,
        supplier: p.supplier?.name ?? null,
        cashOnly: p.cashOnly,
        cost: p.cost?.toString() ?? null,
        cash: p.cashPrice.toString(),
        card: p.cardPrice?.toString() ?? null,
        pct: p.cardSurchargePct?.toString() ?? null,
        promo: p.promoPrice?.toString() ?? null,
      }));
      expect(view).toEqual([
        {
          code: 'CB01-01',
          name: 'REMERA LISA, MANGA CORTA',
          category: 'remeras',
          supplier: 'Proveedor Uno',
          cashOnly: false,
          cost: '5000',
          cash: '10000',
          card: '13500',
          pct: '35',
          promo: null,
        },
        {
          code: 'CB-01-02',
          name: 'CAMISA BLANCA CON BOTONES',
          category: 'remeras',
          supplier: 'Proveedor Uno',
          cashOnly: false,
          cost: '4000.5',
          cash: '12150',
          card: '16400',
          pct: '34.98',
          promo: null,
        },
        {
          code: 'CB04-01',
          name: 'JEAN',
          category: 'Jeans',
          supplier: null,
          cashOnly: false,
          cost: null,
          cash: '12150',
          card: '16400',
          pct: '35',
          promo: '9600',
        },
        {
          code: 'CB104-01',
          name: 'OFERTA REMERA BASICA',
          category: 'Ofertas',
          supplier: 'Mayorista Dos',
          cashOnly: true,
          cost: '2000',
          cash: '4000',
          card: null,
          pct: null,
          promo: null,
        },
        {
          code: 'CB105-05',
          name: 'CONJUNTO SASTRERO',
          category: 'Conjuntos',
          supplier: null,
          cashOnly: false,
          cost: '10000',
          cash: '20000',
          card: '27000',
          pct: '35',
          promo: null,
        },
        {
          code: 'CB04-02',
          name: 'JEAN MOM',
          category: 'Jeans',
          supplier: null,
          cashOnly: false,
          cost: '20000',
          cash: '15000',
          card: '20250',
          pct: '35',
          promo: null,
        },
        {
          code: 'CB16-01',
          name: 'PANTALON MORLEY',
          category: 'Pantalón morley',
          supplier: null,
          cashOnly: false,
          cost: '100',
          cash: '10000',
          card: '11000',
          pct: '10',
          promo: '10000',
        },
      ]);

      let units = 0;
      for (const p of products) {
        expect(p.variants).toHaveLength(1);
        const [variant] = p.variants;
        expect(variant).toMatchObject({ color: '', active: true });
        expect(variant.size.label).toBe('Sin talle');
        expect(variant.stockMovements).toEqual([
          expect.objectContaining({
            type: StockMovementType.INITIAL_LOAD,
            quantity: variant.stock,
            stockAfter: variant.stock,
            reason: IMPORT_REASON,
            userId: ownerId,
            saleId: null,
          }),
        ]);
        units += variant.stock;
        expect(p.priceHistory).toEqual([
          expect.objectContaining({
            cost: p.cost,
            cashPrice: p.cashPrice,
            cardPrice: p.cardPrice,
            promoPrice: p.promoPrice,
            cardSurchargePct: p.cardSurchargePct,
            changedById: ownerId,
          }),
        ]);
      }
      // CA-16.2: el stock total importado es el de la planilla.
      expect(units).toBe(31);
    });

    it('--cash-only evita el recargo solo si falta tarjeta y conserva el historial', async () => {
      const cashOnly = [' cb04-01 ', 'CB01-01', 'CB01-05', 'CB105-05'];
      const args = options({ cashOnly, skip: ['CB105-05'] });
      const before = await counts();
      const preview = await runImport(prisma, args);
      expect(await counts()).toEqual(before);
      expect(preview.cashOnlyCodes).toEqual(['CB04-01', 'CB104-01']);
      expect(preview.warnings.some((w) => w.row === 6)).toBe(false);

      const saved = await runImport(prisma, { ...args, apply: true });
      expect(saved).toEqual({ ...preview, applied: true });
      const product = await prisma.product.findFirstOrThrow({
        where: { code: 'CB04-01' },
        include: { priceHistory: true, variants: true },
      });
      const prices = { cardPrice: null, cardSurchargePct: null };
      expect(product).toMatchObject({
        ...prices,
        cashOnly: true,
        priceHistory: [prices],
        variants: [{ stock: 1 }],
      });
      expect(product.cashPrice.toString()).toBe('12150');
      expect(product.promoPrice?.toString()).toBe('9600');
      expect(product.priceHistory[0].promoPrice).toEqual(product.promoPrice);
      const regular = await prisma.product.findFirstOrThrow({
        where: { code: 'CB01-01' },
      });
      expect(regular.cashOnly).toBe(false);
      expect(regular.cardPrice?.toString()).toBe('13500');
    });

    it('--skip saltea ese código y lo lista', async () => {
      const report = await runImport(
        prisma,
        options({ apply: true, skip: ['cb105-05'] }),
      );
      expect(report).toMatchObject({ products: 6, units: 21 });
      expect(report.skipped).toContainEqual({
        row: 16,
        code: 'CB105-05',
        reason: SKIP.flag,
      });
      expect(await prisma.product.count({ where: { code: 'CB105-05' } })).toBe(
        0,
      );
    });

    it('correrla dos veces no duplica nada', async () => {
      await runImport(prisma, options({ apply: true }));
      const after = await counts();
      const again = await runImport(prisma, options({ apply: true }));
      expect(await counts()).toEqual(after);
      expect(again).toMatchObject({
        products: 0,
        units: 0,
        newCategories: [],
        suppliers: [],
      });
      expect(
        again.skipped
          .filter((s) => s.reason === SKIP.exists)
          .map((s) => s.code),
      ).toEqual([
        'CB01-01',
        'CB-01-02',
        'CB04-01',
        'CB104-01',
        'CB105-05',
        'CB04-02',
        'CB16-01',
        'CB04-03',
      ]);
    });

    it('entra todo o nada: si una prenda falla, no queda ninguna', async () => {
      // Hace fallar el alta de la última prenda que entra, después de haber guardado las otras.
      await prisma.$executeRawUnsafe(`
        CREATE FUNCTION fail_import_test() RETURNS trigger AS $$
        BEGIN
          IF NEW.code = 'CB16-01' THEN RAISE EXCEPTION 'falla de prueba'; END IF;
          RETURN NEW;
        END $$ LANGUAGE plpgsql`);
      await prisma.$executeRawUnsafe(`
        CREATE TRIGGER fail_import_test BEFORE INSERT ON products
        FOR EACH ROW EXECUTE FUNCTION fail_import_test()`);
      try {
        const before = await counts();
        await expect(
          runImport(prisma, options({ apply: true })),
        ).rejects.toThrow('falla de prueba');
        expect(await counts()).toEqual(before);
      } finally {
        await prisma.$executeRawUnsafe(
          'DROP TRIGGER fail_import_test ON products',
        );
        await prisma.$executeRawUnsafe('DROP FUNCTION fail_import_test()');
      }
    });

    it('--user tiene que ser una jefa activa; si no, no guarda nada', async () => {
      await prisma.user.create({
        data: {
          name: 'Ex jefa',
          username: 'exjefa',
          role: UserRole.OWNER,
          active: false,
          passwordHash: 'x',
        },
      });
      const before = await counts();
      for (const user of ['nadie', 'empleada', 'exjefa']) {
        await expect(
          runImport(prisma, options({ apply: true, user })),
        ).rejects.toThrow(
          `La usuaria "${user}" no existe, está dada de baja o no es jefa`,
        );
      }
      expect(await counts()).toEqual(before);
      // Sin importar mayúsculas, como el ingreso.
      await expect(
        runImport(prisma, options({ user: 'JEFA' })),
      ).resolves.toMatchObject({ products: 7 });
    });
  });

  describe('línea de comandos (npm run db:import)', () => {
    const run = promisify(execFile);
    const script = fileURLToPath(
      new URL('../prisma/import-planilla.ts', import.meta.url),
    );
    const cli = (args: string[]) =>
      run(process.execPath, ['--experimental-strip-types', script, ...args], {
        env: { ...process.env },
      });

    it('corre la prueba y muestra el resumen sin guardar', async () => {
      const before = await counts();
      const { stdout } = await cli([
        '--file',
        SHEET,
        '--categories',
        CATEGORIES,
        '--user',
        'jefa',
      ]);
      expect(stdout).toContain('PRUEBA: no se guardó nada');
      expect(stdout).toContain(
        'Prendas que entran: 7 (31 unidades), cada una en el talle "Sin talle".',
      );
      expect(stdout).toContain('  Proveedor Uno: 2 prendas (nuevo)');
      expect(stdout).toContain('  fila 8 · CB01-03 · Stock 0');
      expect(await counts()).toEqual(before);
    });

    it('sin --user termina con error', async () => {
      await expect(
        cli(['--file', SHEET, '--categories', CATEGORIES]),
      ).rejects.toMatchObject({
        code: 1,
        stderr: expect.stringContaining('Falta --user'),
      });
    });
  });
});

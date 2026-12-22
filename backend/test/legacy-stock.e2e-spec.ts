import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import type { INestApplication } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import {
  formatLegacyReport,
  runLegacyImport,
} from '../prisma/import-legacy-stock.js';
import {
  createTestApp,
  createUser,
  PASSWORD,
  resetDatabase,
} from './e2e-app.js';

// HU-17: planilla vieja "ROPA STOCK" (RF-16, RNF-13; contrato S4 §3.9). Solo con CSV ficticios.
const fixture = (name: string) =>
  fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const SHEET = {
  file: fixture('planilla-vieja-ficticia.csv'),
  season: 'SHEET_2023_2026',
} as const;
const SUMMER = {
  file: fixture('planilla-vieja-verano-ficticia.csv'),
  season: 'SUMMER_2022_2023',
} as const;

describe('Planilla vieja (HU-17)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: string;
  let employee: string;

  const http = () => request(app.getHttpServer());
  const get = (query = '', token = owner) =>
    http()
      .get(`/api/legacy-stock${query}`)
      .set('Authorization', `Bearer ${token}`);
  const articles = (res: request.Response) =>
    res.body.items.map((item: { article: string }) => item.article);

  async function login(username: string) {
    const res = await http()
      .post('/api/auth/login')
      .send({ username, password: PASSWORD });
    return res.body.accessToken as string;
  }

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await resetDatabase(prisma);
    await createUser(prisma, 'jefa', UserRole.OWNER);
    await createUser(prisma, 'empleada', UserRole.EMPLOYEE);
    owner = await login('jefa');
    employee = await login('empleada');
  });

  describe('carga (db:import-legacy)', () => {
    it('sin --apply muestra qué haría y no guarda nada', async () => {
      const report = await runLegacyImport(prisma, { ...SHEET, apply: false });
      expect(report.applied).toBe(false);
      expect(report.rows).toHaveLength(5);
      expect(report.emptyCodes).toEqual([8]);
      expect(report.withoutCode).toEqual([9, 10]);
      expect(report.warnings).toEqual([
        {
          row: 7,
          article: 'CB2 -38 PACK',
          message: 'Precio no se entiende: queda vacío',
        },
        {
          row: 12,
          article: 'CB3-02',
          message: 'Ingresaron no se entiende: queda vacío',
        },
        {
          row: 12,
          article: 'CB3-02',
          message: 'Quedaron no se entiende: queda vacío',
        },
      ]);
      expect(await prisma.legacyStock.count()).toBe(0);
    });

    it('CA-17.3: ningún nombre de clienta llega a la base ni a la salida', async () => {
      const report = await runLegacyImport(prisma, { ...SHEET, apply: true });
      const saved = JSON.stringify(await prisma.legacyStock.findMany());
      for (const text of [saved, formatLegacyReport(report)]) {
        expect(text).toContain('CB2 -38 PACK');
        expect(text).not.toMatch(/ficticia|inventada|confirmar/i);
      }
    });

    it('CA-17.1: no toca prendas ni stock', async () => {
      await runLegacyImport(prisma, { ...SHEET, apply: true });
      expect(await prisma.product.count()).toBe(0);
      expect(await prisma.productVariant.count()).toBe(0);
      expect(await prisma.stockMovement.count()).toBe(0);
    });

    it('se niega si la temporada ya está cargada; la otra entra igual', async () => {
      await runLegacyImport(prisma, { ...SHEET, apply: true });
      await expect(
        runLegacyImport(prisma, { ...SHEET, apply: true }),
      ).rejects.toThrow('ya está cargada');
      expect(await prisma.legacyStock.count()).toBe(5);
      await runLegacyImport(prisma, { ...SUMMER, apply: true });
      expect(await prisma.legacyStock.count()).toBe(7);
    });

    it('se niega si el CSV es de la otra hoja', async () => {
      await expect(
        runLegacyImport(prisma, {
          ...SHEET,
          season: SUMMER.season,
          apply: true,
        }),
      ).rejects.toThrow('no tiene los encabezados');
      expect(await prisma.legacyStock.count()).toBe(0);
    });

    it('corre desde la línea de comandos', async () => {
      const { stdout } = await promisify(execFile)(process.execPath, [
        '--experimental-strip-types',
        fileURLToPath(
          new URL('../prisma/import-legacy-stock.ts', import.meta.url),
        ),
        '--file',
        SUMMER.file,
        '--season',
        SUMMER.season,
      ]);
      expect(stdout).toContain('PRUEBA: no se guardó nada');
      expect(stdout).toContain('Filas que entran: 2');
      expect(await prisma.legacyStock.count()).toBe(0);
    });
  });

  describe('GET /legacy-stock', () => {
    beforeEach(async () => {
      // Primero verano: el orden de la respuesta no depende del orden de carga.
      await runLegacyImport(prisma, { ...SUMMER, apply: true });
      await runLegacyImport(prisma, { ...SHEET, apply: true });
    });

    it('CA-17.1: lista en el orden de la planilla, con los datos como están', async () => {
      const res = await get().expect(200);
      expect(res.body).toMatchObject({ total: 7, page: 1, pageSize: 50 });
      expect(articles(res)).toEqual([
        'CB1 -7',
        'CB1-70',
        'CB1-7',
        'CB2 -38 PACK',
        'CB3-02',
        'CB1 -7',
        'CB4 -2',
      ]);
      expect(res.body.items[0]).toEqual({
        id: expect.any(Number),
        season: 'SHEET_2023_2026',
        article: 'CB1 -7',
        received: 4,
        sold: 1,
        price: 12150,
        remaining: 3,
      });
      expect(res.body.items[1].remaining).toBe(-1);
      expect(res.body.items[2]).toMatchObject({
        received: 1,
        sold: null,
        price: null,
        remaining: null,
      });
    });

    it('busca sin importar espacios ni mayúsculas, y sin comodines', async () => {
      expect(articles(await get('?q=cb1-7'))).toEqual([
        'CB1 -7',
        'CB1-70',
        'CB1-7',
        'CB1 -7',
      ]);
      expect(articles(await get('?q=38%20pa'))).toEqual(['CB2 -38 PACK']);
      expect((await get('?q=%25')).body.total).toBe(0);
      expect((await get('?q=%20')).body.total).toBe(7);
    });

    it('filtra por temporada y pagina', async () => {
      const summer = await get('?season=SUMMER_2022_2023&q=CB1').expect(200);
      expect(summer.body.total).toBe(1);
      const page = await get('?page=2&pageSize=3').expect(200);
      expect(page.body).toMatchObject({ total: 7, page: 2, pageSize: 3 });
      expect(articles(page)).toEqual(['CB2 -38 PACK', 'CB3-02', 'CB1 -7']);
      const far = await get('?page=2147483647&pageSize=100').expect(200);
      expect(far.body).toMatchObject({ items: [], total: 7 });
    });

    it.each([
      ['season=2022', 'Elegí una temporada válida'],
      ['page=0', 'La página tiene que ser un entero desde 1'],
      [
        'pageSize=101',
        'El tamaño de página tiene que ser un entero de 1 a 100',
      ],
    ])('400 con %s', async (query, message) => {
      const res = await get(`?${query}`).expect(400);
      expect(res.body).toEqual({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: [message],
      });
    });

    it('CA-17.2: la empleada recibe 403 y sin sesión, 401', async () => {
      const res = await get('', employee).expect(403);
      expect(res.body.code).toBe('FORBIDDEN');
      await http().get('/api/legacy-stock').expect(401);
    });

    it('CA-17.1: es solo lectura', async () => {
      for (const method of ['post', 'put', 'patch', 'delete'] as const) {
        await http()
          [method]('/api/legacy-stock')
          .set('Authorization', `Bearer ${owner}`)
          .expect(404);
      }
    });
  });
});

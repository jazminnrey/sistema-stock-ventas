import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  type ExcelOptions,
  formatExcelReport,
  readExcelArgs,
  runImportExcel,
  runRemoveExcel,
} from '../prisma/import-excel.js';
import { todayInArgentina } from '../src/common/date-range.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import {
  createTestApp,
  createUser,
  PASSWORD,
  resetDatabase,
  seedCatalog,
} from './e2e-app.js';
import { SHEETS, writeWorkbook } from './planilla-ficticia.js';

// HU-31: lo viejo de la planilla en cada apartado, para consultar. Solo con una planilla inventada.
describe('Planilla anterior a la app (HU-31)', () => {
  let app: INestApplication;
  let db: PrismaService;
  let owner: string;
  let employee: string;
  let variantId: number;
  let cashSessionId: number;
  const flags = { ...process.env };
  const file = writeWorkbook();

  const http = () => request(app.getHttpServer());
  const get = (path: string, token = owner) =>
    http().get(`/api/${path}`).auth(token, { type: 'bearer' });
  const post = (path: string, data: object, token = owner) =>
    http()
      .post(`/api/${path}`)
      .auth(token, { type: 'bearer' })
      .send({ requestId: randomUUID(), ...data });
  const login = async (username: string) =>
    (
      await http()
        .post('/api/auth/login')
        .send({ username, password: PASSWORD })
    ).body.accessToken as string;
  const load = (over: Partial<ExcelOptions> = {}) =>
    runImportExcel(db, {
      file,
      user: 'jefa',
      merge: [],
      skip: [],
      apply: true,
      ...over,
    });

  /** La prenda de la planilla ficticia que sigue a prueba (CB-03). */
  const addTrialProduct = async (stock: number) => {
    const size = await db.size.findFirstOrThrow();
    const category = await db.category.findFirstOrThrow();
    const product = await db.product.create({
      data: {
        code: 'CB-03',
        name: 'Top ficticio',
        categoryId: category.id,
        cashPrice: 50,
        cardPrice: 70,
        cardSurchargePct: 40,
        variants: { create: { sizeId: size.id, color: '', stock } },
      },
      include: { variants: true },
    });
    return product.variants[0].id;
  };
  const stockOf = async (id: number) =>
    (await db.productVariant.findUniqueOrThrow({ where: { id } })).stock;

  /** Todo lo que usa la app, para ver que la carga no lo toca. */
  const snapshot = async () =>
    JSON.stringify([
      await db.sale.findMany({ include: { items: true, payments: true } }),
      await db.productVariant.findMany(),
      await db.stockMovement.findMany(),
      await db.cashMovement.findMany(),
      await db.customer.findMany({ where: { name: 'De la app' } }),
      await db.reservation.findMany({
        where: { legacyKey: null },
        include: { payments: true },
      }),
    ]);

  beforeAll(async () => {
    process.env.CASH_ENABLED = 'true';
    process.env.RESERVATIONS_ENABLED = 'true';
    ({ app, prisma: db } = await createTestApp());
  });
  afterAll(async () => {
    process.env = flags;
    await app.close();
  });
  beforeEach(async () => {
    await resetDatabase(db);
    await seedCatalog(db);
    await createUser(db, 'jefa', 'OWNER');
    await createUser(db, 'angy', 'EMPLOYEE');
    owner = await login('jefa');
    employee = await login('angy');
    const size = await db.size.findFirstOrThrow();
    const category = await db.category.create({ data: { name: 'Ficticia' } });
    const product = await db.product.create({
      data: {
        code: 'F-01',
        name: 'Remera ficticia',
        categoryId: category.id,
        cost: 20,
        cashPrice: 100,
        cardPrice: 135,
        cardSurchargePct: 35,
        variants: { create: { sizeId: size.id, color: '', stock: 5 } },
      },
      include: { variants: true },
    });
    variantId = product.variants[0].id;
    await post('cash/reserve', { amount: 500 }).expect(201);
    await post('cash/sessions', { shift: 'MORNING', counted: 1000 }).expect(
      201,
    );
    cashSessionId = (await db.cashSession.findFirstOrThrow()).id;
    // Lo que ya se hizo en la app: una venta y una cuenta.
    await post('sales', {
      items: [{ variantId, quantity: 1 }],
      payments: [{ method: 'QR', amount: 100 }],
    }).expect(201);
    const customer = await post('reservations/customers', {
      name: 'De la app',
    });
    await post('reservations', {
      kind: 'ACCOUNT',
      items: [{ variantId, quantity: 1 }],
      customerId: customer.body.id,
      total: 135,
    }).expect(201);
  });

  describe('carga', () => {
    it('sin --apply muestra qué haría y no guarda nada', async () => {
      const report = await load({ apply: false });
      expect(report.applied).toBe(false);
      expect(report.sales.sales).toHaveLength(7);
      expect(report.sales.cashMovements).toHaveLength(1);
      expect(report.sales.mismatches).toEqual([
        { date: '2026-10-02', sheet: 110, loaded: 100 },
      ]);
      expect(report.repeated).toHaveLength(1);
      expect(formatExcelReport(report)).toContain('deben $ 330');
      expect(await db.legacyTrial.count()).toBe(0);
      expect(await db.reservation.count()).toBe(1);
      expect(await db.customer.count()).toBe(1);
    });

    it('solo suma: no cambia ventas, stock, caja ni cuentas de la app', async () => {
      const before = await snapshot();
      await load();
      expect(await snapshot()).toBe(before);
    });

    it('no se carga dos veces, ni con otra usuaria, ni otro archivo', async () => {
      await load();
      await expect(load()).rejects.toThrow('ya está cargada');
      await runRemoveExcel(db, { apply: true });
      await expect(load({ user: 'angy' })).rejects.toThrow('jefa activa');
      const { CORDOBA: _cordoba, ...rest } = SHEETS;
      await expect(load({ file: writeWorkbook(rest) })).rejects.toThrow(
        'faltan las hojas CORDOBA',
      );
      await expect(
        load({ file: fileURLToPath(import.meta.url) }),
      ).rejects.toThrow('no se pudo leer');
      expect(await db.legacyTrial.count()).toBe(0);
    });

    it('usa la ficha que ya existe y no repite una cuenta cargada a mano', async () => {
      const customer = await post('reservations/customers', {
        name: 'Inventada Uno',
        phone: '351 000',
      });
      await db.reservation.create({
        data: {
          customerId: customer.body.id,
          kind: 'ACCOUNT',
          total: 400,
          paid: 0,
          description: 'Cargada a mano',
        },
      });
      const report = await load();
      expect(report.duplicated.map((a) => a.row)).toEqual([3]);
      expect(report.newCustomers).toEqual(['FICTICIA DOS', 'VANE INVENTADA']);
      const card = await get(`reservations/customers/${customer.body.id}`);
      expect(card.body.debt).toBe(400);
      expect(card.body.records).toHaveLength(2);
    });

    it('--unir junta dos nombres en una ficha', async () => {
      await load({ merge: [['ficticia dos', 'Inventada Uno']] });
      expect(await db.customer.count({ where: { name: 'FICTICIA DOS' } })).toBe(
        0,
      );
      await runRemoveExcel(db, { apply: true });
      await expect(load({ merge: [['Nadie', 'Otra']] })).rejects.toThrow(
        'no hay ninguna cuenta de "Nadie"',
      );
    });

    it('--sin deja afuera una clienta o una sola cuenta, y no cambia las ventas', async () => {
      const all = await load({ apply: false });
      const report = await load({ skip: ['ficticia dos', 'vane inventada:3'] });
      const out = all.accounts.filter(
        (a) => a.name === 'FICTICIA DOS' || a.sheet === 'VANE INVENTADA',
      );
      expect(out.length).toBeGreaterThan(1);
      expect(report.leftOut.map((a) => a.key).sort()).toEqual(
        out.map((a) => a.key).sort(),
      );
      expect(report.accounts).toHaveLength(all.accounts.length - out.length);
      expect(report.sales.sales).toEqual(all.sales.sales);
      expect(
        await db.customer.count({
          where: { name: { in: ['FICTICIA DOS', 'VANE INVENTADA'] } },
        }),
      ).toBe(0);
      await runRemoveExcel(db, { apply: true });
      for (const skip of [['Nadie'], ['CUENTAS:9999']])
        await expect(load({ skip })).rejects.toThrow(
          `--sin: no hay ninguna cuenta de "${skip[0]}"`,
        );
    });

    it('--solo suma una cuenta que había quedado afuera, con lo que falta corregido', async () => {
      const all = await load({ apply: false });
      const target = all.accounts.find((a) => !a.settled)!;
      const place = `${target.sheet}:${target.row}`;
      await load({ skip: [place] });
      const before = await snapshot();
      const totals = async () => [
        await db.legacySale.count(),
        await db.legacyTrial.count(),
        await db.reservation.count(),
      ];
      const [sales, trials, reservations] = await totals();
      const only = [{ sheet: target.sheet, row: target.row, owed: 1 }];

      await load({ only, apply: false });
      expect(await totals()).toEqual([sales, trials, reservations]);

      const report = await load({ only });
      expect(report.accounts).toHaveLength(1);
      expect(await totals()).toEqual([sales, trials, reservations + 1]);
      expect(await snapshot()).toBe(before);
      const saved = await db.reservation.findUniqueOrThrow({
        where: { legacyKey: target.key },
      });
      expect(saved.status).toBe('PENDING');
      expect(saved.total.minus(saved.paid).toNumber()).toBe(1);

      // Dos veces: la segunda no agrega nada.
      expect((await load({ only })).already).toBe(1);
      expect(await totals()).toEqual([sales, trials, reservations + 1]);

      await expect(
        load({ only: [{ ...only[0], owed: target.total + 1 }] }),
      ).rejects.toThrow('lo que falta');
      await expect(load({ only: [{ ...only[0], row: 9999 }] })).rejects.toThrow(
        'no hay ninguna cuenta',
      );
    });
    it('--quitar saca solo lo importado y deja lo que tuvo movimientos', async () => {
      const before = await snapshot();
      await load();
      const debt = await db.reservation.findFirstOrThrow({
        where: { legacyKey: 'drive:fila-3' },
      });
      await post(`reservations/${debt.id}/payments`, {
        payment: { method: 'QR', amount: 50 },
      }).expect(201);
      const trial = await runRemoveExcel(db, { apply: false });
      expect(trial).toMatchObject({ applied: false, accounts: 3 });
      expect(await db.legacySale.count()).toBe(7);

      const report = await runRemoveExcel(db, { apply: true });
      expect(report).toMatchObject({ accounts: 3, customers: 2 });
      expect(report.kept.map((k) => k.id)).toEqual([debt.id]);
      expect(await db.legacySale.count()).toBe(0);
      expect(await db.legacyCashMovement.count()).toBe(0);
      expect(await snapshot()).toBe(before);
      // Al volver a cargar, la que quedó no se repite.
      expect((await load()).already).toBe(1);
      expect(
        await db.reservation.count({ where: { legacyKey: { not: null } } }),
      ).toBe(4);
    });

    it('lee --solo con el monto que falta', () => {
      const base = ['--file', 'x.xlsx', '--user', 'jefa'];
      expect(
        readExcelArgs([
          ...base,
          '--solo',
          'VANE EPEC:7',
          '--solo',
          'CUENTAS:9=9000',
        ]),
      ).toMatchObject({
        only: [
          { sheet: 'VANE EPEC', row: 7, owed: null },
          { sheet: 'CUENTAS', row: 9, owed: 9000 },
        ],
      });
      for (const wrong of ['CUENTAS', 'CUENTAS:9=9.000,00'])
        expect(() => readExcelArgs([...base, '--solo', wrong])).toThrow(
          'HOJA:FILA',
        );
      expect(() =>
        readExcelArgs([...base, '--solo', 'CUENTAS:9', '--sin', 'CUENTAS:8']),
      ).toThrow('no van juntos');
    });
    it('corre desde la línea de comandos', async () => {
      const script = fileURLToPath(
        new URL('../prisma/import-excel.ts', import.meta.url),
      );
      const run = (...args: string[]) =>
        promisify(execFile)(
          process.execPath,
          ['--experimental-strip-types', script, ...args],
          { env: { ...process.env } },
        );
      const { stdout } = await run('--file', file, '--user', 'jefa');
      expect(stdout).toContain('PRUEBA: no se guardó nada');
      await expect(run('--quitar', '--file', file)).rejects.toMatchObject({
        stderr: expect.stringContaining('--quitar va solo'),
      });
    });
  });

  describe('ventas viejas', () => {
    beforeEach(() => load());

    it('el día muestra las líneas y suma lo cobrado, con su medio', async () => {
      const day = '2026-10-01';
      const list = await get(`sales/legacy?from=${day}&to=${day}`, employee);
      expect(list.body.total).toBe(5);
      expect(list.body.items.at(-1)).toEqual({
        id: expect.any(Number),
        date: day,
        seller: 'Angy',
        kind: 'SALE',
        code: 'CB-01',
        description: 'REMERA',
        quantity: 2,
        amount: 200,
        collected: 200,
        note: null,
        payments: [{ method: 'CASH', amount: 200 }],
      });
      const { body } = await get(`sales/summary?date=${day}`, employee);
      expect(body).toMatchObject({
        total: 700,
        salesCount: 0,
        legacy: { garments: 5, collected: 700, unknownMethod: 50 },
      });
      const amounts = Object.fromEntries(
        body.byMethod.map((m: { method: string; amount: number }) => [
          m.method,
          m.amount,
        ]),
      );
      expect(amounts).toMatchObject({ CASH: 400, TRANSFER: 100, QR: 150 });
    });

    it('vale el título del día; un domingo, la fecha de las líneas', async () => {
      const dates = await db.legacySale.findMany({
        where: { sheetRow: { gte: 10 } },
        orderBy: { sheetRow: 'asc' },
        include: { payments: true },
      });
      expect(
        dates.map((s) => [
          s.date.toISOString().slice(0, 10),
          s.payments[0].method,
        ]),
      ).toEqual([
        ['2026-10-02', 'CREDIT'],
        ['2026-10-03', 'DEBIT'],
      ]);
    });

    it('filtra por medio y vendedora; no tiene Córdoba ni anuladas', async () => {
      const total = async (query: string) =>
        (await get(`sales/legacy?from=2026-10-01&to=2026-10-31&${query}`)).body
          .total;
      const angy = await db.user.findUniqueOrThrow({
        where: { username: 'angy' },
      });
      expect(await total('method=TRANSFER')).toBe(1);
      expect(await total(`sellerId=${angy.id}`)).toBe(4);
      expect(await total('sellerId=9999')).toBe(0);
      expect(await total('channel=CORDOBA')).toBe(0);
      expect(await total('status=VOIDED')).toBe(0);
      expect(await total('pageSize=2')).toBe(7);
    });

    it('el mes y cada día suman lo mismo; solo la jefa', async () => {
      const { body } = await get('sales/monthly?year=2026');
      const october = body.months[9];
      expect(october).toMatchObject({
        total: 900,
        salesCount: 0,
        averageTicket: null,
        legacy: { garments: 7, collected: 900, unknownMethod: 50 },
      });
      const daily = await get('sales/daily?month=2026-10').expect(200);
      expect(daily.body).toEqual({
        month: '2026-10',
        days: [
          { date: '2026-10-03', total: 100, salesCount: 0, legacyGarments: 1 },
          { date: '2026-10-02', total: 100, salesCount: 0, legacyGarments: 1 },
          { date: '2026-10-01', total: 700, salesCount: 0, legacyGarments: 5 },
        ],
      });
      await get('sales/daily?month=2026-10', employee).expect(403);
      await get('sales/daily?month=2026-13').expect(400);
      await get('sales/daily').expect(400);
    });
  });

  describe('cuentas viejas', () => {
    beforeEach(() => load());

    it('la ficha muestra qué sacó, qué pagó y si debe, también lo saldado', async () => {
      const customer = await db.customer.findFirstOrThrow({
        where: { name: 'INVENTADA UNO' },
      });
      const { body } = await get(
        `reservations/customers/${customer.id}`,
        employee,
      );
      expect(body.debt).toBe(250);
      expect(body.records).toMatchObject([
        {
          status: 'PAID',
          description: '1 x JEAN',
          paid: 300,
          balance: 0,
          legacy: true,
          createdAt: '2026-10-02T21:00:00.000Z',
        },
        {
          status: 'PENDING',
          balance: 250,
          originalPayments: '2026-10-01 11:00 | GI cobró $150,00 | QR | ABONA',
        },
      ]);
      expect((await get('reservations/debtors')).body).toHaveLength(3);
    });

    it('un pago hecho en la app suma en caja, en el día y en el mes, una sola vez', async () => {
      const today = todayInArgentina();
      const debt = await db.reservation.findFirstOrThrow({
        where: { legacyKey: 'drive:fila-3' },
      });
      const paid = await post(`reservations/${debt.id}/payments`, {
        cashSessionId,
        payment: { method: 'CASH', amount: 250 },
      }).expect(201);
      expect(paid.body).toMatchObject({ status: 'PAID', saleId: null });
      const { body } = await get(`sales/summary?date=${today}`);
      expect(body).toMatchObject({
        total: 350, // 100 de la venta de la app + 250 de la cuenta vieja.
        salesCount: 1,
        oldDebts: { count: 1, collected: 250 },
      });
      const month = (await get(`sales/monthly?year=${today.slice(0, 4)}`)).body
        .months[Number(today.slice(5, 7)) - 1];
      expect(month).toMatchObject({
        averageTicket: 100,
        oldDebts: { count: 1, collected: 250 },
      });
      expect(
        await db.cashMovement.count({ where: { kind: 'RESERVATION' } }),
      ).toBe(1);
      // El pago de una cuenta de la app sigue apareciendo recién con su venta.
      const own = await db.reservation.findFirstOrThrow({
        where: { legacyKey: null },
      });
      await post(`reservations/${own.id}/payments`, {
        payment: { method: 'QR', amount: 35 },
      }).expect(201);
      expect((await get(`sales/summary?date=${today}`)).body.total).toBe(350);
    });
  });

  describe('Córdoba y caja', () => {
    beforeEach(() => load());

    it('la lista de Córdoba trae el estado de cada prenda', async () => {
      const { body } = await get('legacy-trials', employee).expect(200);
      expect(
        body.items.map((t: { customer: string; status: string }) => [
          t.customer,
          t.status,
        ]),
      ).toEqual([
        ['FICTICIA CBA', 'ON_TRIAL'],
        ['INVENTADA CBA', 'RETURNED'],
        ['INVENTADA CBA', 'PAID'],
      ]);
      expect(body.counts).toMatchObject({ PAID: 1, RETURNED: 1, ON_TRIAL: 1 });
      const some = await get('legacy-trials?status=PAID&q=inventada');
      expect(some.body).toMatchObject({ total: 1, counts: { RETURNED: 1 } });
      await get('legacy-trials?status=OTRO').expect(400);
      // Una empleada que se llevó algo está en la misma hoja: se reconoce por el nombre.
      await db.legacyTrial.updateMany({
        where: { status: 'RETURNED' },
        data: { customer: 'ANGY' },
      });
      const ours = await get('legacy-trials?origin=STORE');
      expect(ours.body).toMatchObject({
        total: 1,
        items: [{ customer: 'ANGY' }],
        counts: { RETURNED: 1, PAID: 0 },
      });
      const cordoba = await get('legacy-trials?origin=CORDOBA');
      expect(cordoba.body).toMatchObject({ total: 2, counts: { RETURNED: 0 } });
      await get('legacy-trials?origin=OTRO').expect(400);
    });

    it('corregir el estado de una prenda cerrada queda registrado y no mueve plata ni stock', async () => {
      const { items } = (await get('legacy-trials?status=PAID')).body;
      const before = await snapshot();
      const day = (await get('sales/summary?date=2026-10-05')).body;
      const change = (id: number, status: string) =>
        http()
          .patch(`/api/legacy-trials/${id}`)
          .auth(employee, { type: 'bearer' })
          .send({ status });
      const { body } = await change(items[0].id, 'RETURNED').expect(200);
      expect(body).toMatchObject({
        status: 'RETURNED',
        changed: { from: 'PAID', by: expect.any(String) },
      });
      expect(await snapshot()).toBe(before);
      expect((await get('sales/summary?date=2026-10-05')).body).toEqual(day);
      await change(items[0].id, 'ON_TRIAL').expect(400);
      await change(items[0].id, 'OTRO').expect(400);
      await change(999999, 'PAID').expect(404);

      // Sacar lo viejo y volver a cargarlo no pisa la corrección.
      expect(await runRemoveExcel(db, { apply: true })).toMatchObject({
        trials: 2,
        keptTrials: 1,
      });
      await load();
      expect((await get('legacy-trials')).body).toMatchObject({
        total: 3,
        counts: { PAID: 0, RETURNED: 2 },
      });
    });

    it('la que no está clara en el stock no se aparta: se avisa', async () => {
      await runRemoveExcel(db, { apply: true });
      expect((await load()).looseTrials[0].message).toContain(
        'ese código no está en la app',
      );
      await runRemoveExcel(db, { apply: true });
      const id = await addTrialProduct(0);
      expect((await load()).looseTrials[0].message).toContain(
        'no quedan unidades',
      );
      expect(await stockOf(id)).toBe(0);
    });

    it('la que sigue a prueba queda apartada y se marca como una de la app, también una empleada', async () => {
      await runRemoveExcel(db, { apply: true });
      const id = await addTrialProduct(2);
      expect(await load()).toMatchObject({ heldTrials: 1, looseTrials: [] });
      expect(await stockOf(id)).toBe(1);
      expect((await get('legacy-trials')).body.total).toBe(2);
      const trial = async () =>
        (await get('reservations', employee)).body.find(
          (r: { kind: string; status: string }) =>
            r.kind === 'TRIAL' && r.status !== 'CANCELLED',
        );
      expect(await trial()).toMatchObject({
        status: 'PENDING',
        channel: 'CORDOBA',
        fromSheet: true,
        legacy: false,
        total: 50,
        customer: { name: 'FICTICIA CBA' },
      });

      // Sin tocarla, --quitar la devuelve al stock y se puede volver a cargar.
      expect(await runRemoveExcel(db, { apply: true })).toMatchObject({
        releasedTrials: 1,
        keptTrials: 0,
      });
      expect(await stockOf(id)).toBe(2);
      await load();
      expect(await stockOf(id)).toBe(1);

      // Paga hoy: una venta de hoy en la app, una sola vez, y el stock no se mueve de nuevo.
      const sold = (await get('sales/summary')).body;
      const paid = await post(
        `reservations/${(await trial()).id}/payments`,
        { payment: { method: 'TRANSFER', amount: 50 } },
        employee,
      ).expect(201);
      expect(paid.body.saleId).toEqual(expect.any(Number));
      expect((await get('sales/summary')).body).toMatchObject({
        total: sold.total + 50,
        oldDebts: sold.oldDebts,
      });
      expect(await stockOf(id)).toBe(1);

      // Ya marcada, ni sacar lo viejo ni volver a cargarlo la cambian.
      expect(await runRemoveExcel(db, { apply: true })).toMatchObject({
        releasedTrials: 0,
        keptTrials: 1,
      });
      await load();
      expect(await stockOf(id)).toBe(1);
      expect(await trial()).toMatchObject({ status: 'PAID' });
      expect((await get('legacy-trials')).body.total).toBe(2);
    });

    it('el historial de caja muestra los movimientos de la planilla ese día; solo la jefa', async () => {
      const { body } = await get('cash/history?date=2026-10-01').expect(200);
      expect(body).toEqual({
        date: '2026-10-01',
        sessions: [],
        legacy: [
          {
            id: expect.any(Number),
            seller: 'Gi',
            description: 'RETIRO',
            amount: -900,
          },
        ],
      });
      await get('cash/history?date=2026-10-01', employee).expect(403);
      // No toca el efectivo del turno abierto.
      const today = await get('cash/history');
      expect(today.body.legacy).toEqual([]);
      expect(today.body.sessions[0].expected).toBe(1000);
    });

    it('sin sesión, 401', async () => {
      for (const path of ['legacy-trials', 'sales/legacy', 'sales/daily'])
        await http().get(`/api/${path}`).expect(401);
      await http().patch('/api/legacy-trials/1').expect(401);
    });
  });
});

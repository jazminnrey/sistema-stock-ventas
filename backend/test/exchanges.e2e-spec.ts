import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import request from 'supertest';
import {
  lastBusinessDay,
  toDateColumn,
} from '../src/closed-days/business-days.js';
import { startOfDay, todayInArgentina } from '../src/common/date-range.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import {
  createTestApp,
  createUser,
  PASSWORD,
  resetDatabase,
  seedCatalog,
} from './e2e-app.js';

type Body = Record<string, unknown>;

const HOLDER = { name: 'Clienta De Prueba', phone: '351 000-0000' };
const TODAY = todayInArgentina();

// HU-26, parte 1: cambios, devoluciones y emisión del saldo (contrato S5 §3.2 a §3.7).
describe('Cambios y devoluciones (HU-26)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: string;
  let employee: string;
  /** Variantes por nombre (datos ficticios), con stock 10 salvo que diga otra cosa. */
  let v: Record<string, number>;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const get = (path: string, token = employee) =>
    http().get(`/api${path}`).set('Authorization', `Bearer ${token}`);
  const post = (path: string, body: object, token = employee) =>
    http()
      .post(`/api${path}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  async function login(username: string) {
    const res = await http()
      .post('/api/auth/login')
      .send({ username, password: PASSWORD });
    return res.body.accessToken as string;
  }

  /** Vende y devuelve el id de la venta y el de cada línea. */
  async function sell(
    items: [number, number][],
    amount: number,
    extra: Body = {},
    method = 'CASH',
  ) {
    const res = await post('/sales', {
      items: items.map(([variantId, quantity]) => ({ variantId, quantity })),
      payments: [
        { method, amount, ...(method === 'CREDIT' ? { installments: 3 } : {}) },
      ],
      ...extra,
    }).expect(201);
    const rows = await prisma.saleItem.findMany({
      where: { saleId: res.body.id },
      orderBy: { id: 'asc' },
    });
    return {
      saleId: res.body.id as number,
      lines: rows.map((r) => r.id),
      rows,
    };
  }

  /** Cuerpo de un cambio con venta: devuelve `quantity` de la primera línea. */
  const swap = (
    sale: { saleId: number; lines: number[] },
    deliveries: [number, number][],
    extra: Body = {},
    quantity = 1,
  ): Body => ({
    saleId: sale.saleId,
    returns: [{ saleItemId: sale.lines[0], quantity }],
    deliveries: deliveries.map(([variantId, q]) => ({
      variantId,
      quantity: q,
    })),
    priceList: deliveries.length ? 'CASH' : null,
    ...extra,
  });
  const confirm = (body: Body, extra: Body = {}): Body => ({
    ...body,
    requestId: randomUUID(),
    reason: 'No le quedó',
    amountDue: 0,
    creditToIssue: 0,
    payments: [],
    ...extra,
  });

  const stockOf = async (id: number) =>
    (await prisma.productVariant.findUniqueOrThrow({ where: { id } })).stock;
  const setSaleDate = (id: number, day: string) =>
    prisma.sale.update({
      where: { id },
      data: { createdAt: new Date(startOfDay(day).getTime() + 12 * 3600_000) },
    });

  beforeEach(async () => {
    await resetDatabase(prisma);
    await seedCatalog(prisma);
    await createUser(prisma, 'jefa', UserRole.OWNER);
    await createUser(prisma, 'zoe', UserRole.EMPLOYEE);
    owner = await login('jefa');
    employee = await login('zoe');
    const category = await prisma.category.create({ data: { name: 'Ropa' } });
    const [m, l] = await Promise.all(
      ['M', 'L'].map((label) =>
        prisma.size.findFirstOrThrow({ where: { label } }),
      ),
    );
    const product = async (
      code: string,
      cashPrice: number,
      extra: { promoPrice?: number; cashOnly?: boolean; pair?: number } = {},
    ) => {
      const { pair, ...data } = extra;
      const row = await prisma.product.create({
        data: {
          code,
          name: `Prenda ${code}`,
          categoryId: category.id,
          cost: 1000,
          cashPrice,
          cardPrice: extra.cashOnly ? null : cashPrice * 1.35,
          cardSurchargePct: extra.cashOnly ? null : 35,
          ...data,
          ...(pair
            ? { quantityPrices: { create: { quantity: 2, totalPrice: pair } } }
            : {}),
          variants: {
            create: [m, l].map((s) => ({ sizeId: s.id, stock: 10 })),
          },
        },
        include: { variants: { orderBy: { id: 'asc' } } },
      });
      return row.variants.map((x) => x.id);
    };
    v = {};
    [v.remeraM, v.remeraL] = await product('R-01', 20000);
    [v.camperaM] = await product('C-01', 30000);
    [v.topM] = await product('T-01', 12000);
    [v.promoM] = await product('P-01', 20000, { promoPrice: 15000 });
    [v.contadoM] = await product('K-01', 25000, { cashOnly: true });
    [v.parM] = await product('Q-01', 5000, { pair: 8000 });
  });

  describe('buscar la compra (CA-26.1)', () => {
    it('por prenda, la más nueva primero, con lo que queda por cambiar y el último día', async () => {
      const first = await sell([[v.remeraM, 2]], 40000);
      const second = await sell([[v.remeraL, 1]], 27000, {}, 'CREDIT');
      await sell([[v.topM, 1]], 12000);
      await post('/exchanges', confirm(swap(first, [[v.remeraL, 1]]))).expect(
        201,
      );

      const res = await get('/exchanges/candidates?q=%20r-01').expect(200);
      expect(res.body).toMatchObject({ total: 2, page: 1, pageSize: 20 });
      expect(res.body.items[0]).toMatchObject({
        saleId: second.saleId,
        unitPrice: 27000,
        status: 'ELIGIBLE',
      });
      expect(res.body.items[1]).toEqual({
        saleId: first.saleId,
        saleItemId: first.lines[0],
        createdAt: expect.any(String),
        customerName: null,
        variant: {
          id: v.remeraM,
          color: '',
          product: {
            id: expect.any(Number),
            code: 'R-01',
            name: 'Prenda R-01',
          },
          size: { id: expect.any(Number), label: 'M' },
        },
        quantity: 2,
        remainingQuantity: 1,
        unitPrice: 20000,
        priceKind: 'REGULAR',
        lastDay: lastBusinessDay(TODAY, new Set()),
        status: 'ELIGIBLE',
      });
    });

    it('guarda cómo se cobró cada línea y muestra por qué no tiene cambio (CA-26.10)', async () => {
      await sell([[v.promoM, 1]], 15000);
      await sell([[v.promoM, 1]], 27000, {}, 'CREDIT');
      await sell([[v.contadoM, 1]], 25000);
      await sell([[v.parM, 2]], 8000);
      await sell([[v.parM, 1]], 5000);
      const kinds = await prisma.saleItem.findMany({ orderBy: { id: 'asc' } });
      expect(kinds.map((k) => k.priceKind)).toEqual([
        'PROMO',
        'REGULAR',
        'CASH_ONLY',
        'QUANTITY',
        'REGULAR',
      ]);
      const statuses = async (code: string) =>
        (await get(`/exchanges/candidates?q=${code}`)).body.items.map(
          (i: { status: string }) => i.status,
        );
      expect(await statuses('P-01')).toEqual(['ELIGIBLE', 'EXCLUDED']);
      expect(await statuses('K-01')).toEqual(['EXCLUDED']);
      expect(await statuses('Q-01')).toEqual(['ELIGIBLE', 'EXCLUDED']);
    });

    it('una venta anterior dice que no se sabe, y se puede cambiar igual', async () => {
      const sale = await sell([[v.remeraM, 1]], 20000);
      await prisma.saleItem.updateMany({ data: { priceKind: null } });
      const res = await get('/exchanges/candidates?q=R-01').expect(200);
      expect(res.body.items[0]).toMatchObject({
        priceKind: null,
        status: 'UNKNOWN',
      });
      await post('/exchanges', confirm(swap(sale, [[v.remeraL, 1]]))).expect(
        201,
      );
    });

    it('sin anuladas ni Córdoba; sin resultados, vacía; "_" no es un comodín', async () => {
      const voided = await sell([[v.remeraM, 1]], 20000);
      await post(
        `/sales/${voided.saleId}/void`,
        { reason: 'Mal cargada' },
        owner,
      ).expect(200);
      await sell([[v.remeraM, 1]], 20000, { channel: 'CORDOBA' });
      for (const code of ['R-01', 'NADA', 'R_01']) {
        const res = await get(`/exchanges/candidates?q=${code}`);
        expect(res.body).toMatchObject({ items: [], total: 0 });
      }
      await get('/exchanges/candidates?q=R-01&pageSize=101').expect(400);
      await get('/exchanges/candidates?date=24-12-2026').expect(400);
    });

    it('por palabras de la prenda, por día y por clienta; sin nada, las últimas', async () => {
      const remera = await sell([[v.remeraM, 1]], 20000);
      const top = await sell([[v.topM, 1]], 12000);
      await setSaleDate(remera.saleId, '2026-06-01');
      await prisma.productVariant.update({
        where: { id: v.topM },
        data: { color: 'Negro' },
      });
      await prisma.reservation.create({
        data: {
          customer: { create: { name: 'María Gómez' } },
          kind: 'ACCOUNT',
          status: 'PAID',
          total: 12000,
          paid: 12000,
          description: 'x',
          sale: { connect: { id: top.saleId } },
        },
      });
      const find = async (query: string) =>
        (
          await get(`/exchanges/candidates?${query}`).expect(200)
        ).body.items.map((i: { saleId: number }) => i.saleId);
      const [r, t] = [remera.saleId, top.saleId];
      expect(await find('')).toEqual([t, r]);
      expect(await find('q=prenda')).toEqual([t, r]);
      expect(await find('q=negro%20prenda')).toEqual([t]);
      expect(await find('q=negro%20r-01')).toEqual([]);
      expect(await find('q=maria')).toEqual([t]);
      expect(await find('q=GOMEZ%20t-01')).toEqual([t]);
      expect(await find('date=2026-06-01')).toEqual([r]);
      expect(await find('q=maria&date=2026-06-01')).toEqual([]);
      const res = await get('/exchanges/candidates?q=maria');
      expect(res.body.items[0].customerName).toBe('María Gómez');
    });
  });

  describe('cambiar (CA-26.2, CA-26.5 y CA-26.6)', () => {
    it('otro talle sin diferencia: mueve el stock, queda en el historial y la venta no cambia', async () => {
      const sale = await sell([[v.remeraM, 2]], 40000);
      await prisma.product.updateMany({
        where: { code: 'R-01' },
        data: { cashPrice: 25000 },
      });
      const body = swap(sale, [[v.remeraL, 1]]);
      const preview = await post('/exchanges/preview', body).expect(200);
      expect(preview.body).toMatchObject({
        saleId: sale.saleId,
        priceList: 'CASH',
        returnedTotal: 20000,
        deliveredTotal: 20000,
        amountDue: 0,
        creditToIssue: 0,
      });
      expect(preview.body.deliveries[0]).toMatchObject({
        unitPrice: 20000,
        available: 10,
        variant: { id: v.remeraL, product: { code: 'R-01' } },
      });
      expect(await stockOf(v.remeraM)).toBe(8); // la cotización no guarda nada

      const res = await post('/exchanges', confirm(body)).expect(201);
      expect(res.body).toEqual({
        id: 1,
        saleId: sale.saleId,
        reason: 'No le quedó',
        user: { id: expect.any(Number), name: 'zoe' },
        createdAt: expect.any(String),
        priceList: 'CASH',
        returns: [
          {
            saleItemId: sale.lines[0],
            variant: expect.objectContaining({ id: v.remeraM }),
            quantity: 1,
            unitPrice: 20000,
            lineTotal: 20000,
          },
        ],
        deliveries: [
          {
            variant: expect.objectContaining({ id: v.remeraL }),
            quantity: 1,
            unitPrice: 20000,
            lineTotal: 20000,
          },
        ],
        returnedTotal: 20000,
        deliveredTotal: 20000,
        amountDue: 0,
        creditIssued: 0,
        payments: [],
        storeCredit: null,
      });
      expect((await get('/exchanges/1').expect(200)).body).toEqual(res.body);
      expect(await stockOf(v.remeraM)).toBe(9);
      expect(await stockOf(v.remeraL)).toBe(9);

      const moves = await get('/stock-movements?type=EXCHANGE_RETURN');
      expect(moves.body.items).toHaveLength(1);
      expect(moves.body.items[0]).toMatchObject({
        type: 'EXCHANGE_RETURN',
        quantity: 1,
        stockAfter: 9,
        reason: 'Cambio #1: No le quedó',
        sale: null,
        exchange: { id: 1 },
        user: { name: 'zoe' },
      });
      const out = await get('/stock-movements?type=EXCHANGE_DELIVERY');
      expect(out.body.items[0]).toMatchObject({ quantity: -1, stockAfter: 9 });
      const all = await get('/stock-movements');
      expect(
        all.body.items.find((x: { type: string }) => x.type === 'SALE')
          .exchange,
      ).toBeNull();

      const original = await get(`/sales/${sale.saleId}`).expect(200);
      expect(original.body).toMatchObject({
        status: 'COMPLETED',
        total: 40000,
        exchanges: [{ id: 1, createdAt: res.body.createdAt }],
      });
    });

    it('solo registra los billetes de la diferencia una vez en caja', async () => {
      const sale = await sell([[v.remeraM, 1]], 20000);
      const prior = process.env.CASH_ENABLED;
      process.env.CASH_ENABLED = 'true';
      try {
        await post(
          '/cash/reserve',
          { amount: 0, requestId: randomUUID() },
          owner,
        ).expect(201);
        const body = {
          ...confirm(swap(sale, [[v.camperaM, 1]]), {
            amountDue: 10000,
            payments: [
              { method: 'CASH', amount: 4000 },
              { method: 'QR', amount: 6000 },
            ],
          }),
          cashSessionId: 1,
        };
        await post('/exchanges', body, owner).expect(409);
        await post('/cash/sessions', {
          counted: 0,
          shift: 'MORNING',
          requestId: randomUUID(),
        }).expect(201);
        await post('/exchanges', body, owner).expect(201);
        await post('/exchanges', body, owner).expect(201);
        expect((await get('/cash/status')).body.session.expected).toBe(4000);
        expect(await prisma.cashMovement.count()).toBe(1);
      } finally {
        if (prior === undefined) delete process.env.CASH_ENABLED;
        else process.env.CASH_ENABLED = prior;
      }
    });
    it('una más cara: cobra la diferencia y suma en el día, el mes y su medio', async () => {
      const sale = await sell([[v.remeraM, 1]], 20000);
      const res = await post(
        '/exchanges',
        confirm(swap(sale, [[v.camperaM, 1]]), {
          amountDue: 10000,
          payments: [
            { method: 'CASH', amount: 4000 },
            { method: 'QR', amount: 6000, reference: 'abc' },
          ],
        }),
        owner,
      ).expect(201);
      expect(res.body).toMatchObject({
        amountDue: 10000,
        payments: [
          { method: 'CASH', amount: 4000, installments: null },
          { method: 'QR', amount: 6000, reference: 'abc' },
        ],
      });
      const day = (await get('/sales/summary').expect(200)).body;
      expect(day).toMatchObject({
        total: 30000,
        salesCount: 1,
        exchanges: { count: 1, collected: 10000 },
      });
      expect(day.byMethod[0]).toEqual({
        method: 'CASH',
        amount: 24000,
        count: 1,
      });
      const year = (await get('/sales/monthly', owner).expect(200)).body;
      expect(
        year.months.find(
          (x: { month: string }) => x.month === TODAY.slice(0, 7),
        ),
      ).toMatchObject({
        total: 30000,
        averageTicket: 20000,
        exchanges: { count: 1, collected: 10000 },
      });
    });

    it('con crédito en la diferencia, lo nuevo va a precio tarjeta', async () => {
      const sale = await sell([[v.remeraM, 1]], 20000);
      const body = swap(sale, [[v.camperaM, 1]], { priceList: 'CARD' });
      const preview = await post('/exchanges/preview', body).expect(200);
      expect(preview.body).toMatchObject({
        priceList: 'CARD',
        amountDue: 20500,
      });
      const res = await post(
        '/exchanges',
        confirm(body, {
          amountDue: 20500,
          payments: [
            { method: 'CASH', amount: 500 },
            { method: 'CREDIT', amount: 20000, installments: 3 },
          ],
        }),
      ).expect(201);
      expect(res.body.payments[1]).toMatchObject({
        installments: 3,
        installmentAmount: 6667,
      });
    });

    it('varias por una', async () => {
      const sale = await sell(
        [
          [v.remeraM, 1],
          [v.topM, 1],
        ],
        32000,
      );
      const res = await post(
        '/exchanges',
        confirm(
          {
            ...swap(sale, [[v.camperaM, 1]]),
            returns: sale.lines.map((saleItemId) => ({
              saleItemId,
              quantity: 1,
            })),
          },
          { creditToIssue: 2000, holder: HOLDER },
        ),
      ).expect(201);
      expect(res.body.returns).toHaveLength(2);
      expect(res.body.creditIssued).toBe(2000);
      expect(await stockOf(v.topM)).toBe(10);
    });
  });

  describe('sin venta identificada (CA-26.1, §8 #9)', () => {
    const loose = (extra: Body = {}): Body => ({
      saleId: null,
      returns: [
        { variantId: v.remeraM, quantity: 1, recognizedUnitPrice: 18000 },
      ],
      deliveries: [{ variantId: v.topM, quantity: 1 }],
      priceList: 'CASH',
      ...extra,
    });

    it('se acepta con importe y motivo, y la jefa lo ve en la lista', async () => {
      const sale = await sell([[v.remeraM, 1]], 20000);
      await post('/exchanges', confirm(swap(sale, [[v.remeraL, 1]]))).expect(
        201,
      );
      const res = await post(
        '/exchanges',
        confirm(loose(), { creditToIssue: 6000, holder: HOLDER }),
      ).expect(201);
      expect(res.body.returns[0]).toMatchObject({
        saleItemId: null,
        unitPrice: 18000,
      });
      const list = await get('/exchanges?unlinked=true', owner).expect(200);
      expect(list.body).toMatchObject({ total: 1, page: 1, pageSize: 20 });
      expect(list.body.items[0]).toEqual(res.body);
      expect((await get('/exchanges', owner)).body.total).toBe(2);
      await get('/exchanges?unlinked=true').expect(403);
      await get('/exchanges?unlinked=quizas', owner).expect(400);
    });

    it('una "solo contado" no tiene cambio; una variante que no existe, 400', async () => {
      const returns = (variantId: number) => [
        { variantId, quantity: 1, recognizedUnitPrice: 1000 },
      ];
      const cashOnly = await post(
        '/exchanges/preview',
        loose({ returns: returns(v.contadoM) }),
      ).expect(400);
      expect(cashOnly.body.code).toBe('EXCHANGE_NOT_ALLOWED');
      const missing = await post(
        '/exchanges/preview',
        loose({ returns: returns(99999) }),
      ).expect(400);
      expect(missing.body.code).toBe('VARIANT_NOT_AVAILABLE');
    });

    it('un importe que no entra en la base es 400, no 500', async () => {
      const res = await post(
        '/exchanges/preview',
        loose({
          returns: [
            {
              variantId: v.remeraM,
              quantity: 999,
              recognizedUnitPrice: 9_999_999_999,
            },
          ],
        }),
      ).expect(400);
      expect(res.body.message).toEqual(['El monto es demasiado grande']);
    });
  });

  describe('saldo a favor (CA-26.12)', () => {
    it('sin reemplazo: queda todo a favor, con número, titular y vencimiento', async () => {
      await prisma.closedDay.create({
        data: { date: toDateColumn(TODAY), name: 'Cerrado' },
      });
      const sale = await sell([[v.remeraM, 1]], 20000);
      const res = await post(
        '/exchanges',
        confirm(swap(sale, []), { creditToIssue: 20000, holder: HOLDER }),
      ).expect(201);
      const expiresOn = lastBusinessDay(TODAY, new Set([TODAY]));
      expect(res.body).toMatchObject({
        priceList: null,
        deliveries: [],
        creditIssued: 20000,
        storeCredit: { id: 1, originalAmount: 20000, expiresOn },
      });
      expect(JSON.stringify(res.body)).not.toContain(HOLDER.name);

      const credit = {
        id: 1,
        exchangeId: res.body.id,
        holderName: HOLDER.name,
        originalAmount: 20000,
        availableAmount: 20000,
        issuedAt: expect.any(String),
        issuedBy: { id: expect.any(Number), name: 'zoe' },
        expiresOn,
        status: 'AVAILABLE',
        uses: [],
      };
      expect((await get('/store-credits/1').expect(200)).body).toEqual(credit);
      expect((await get('/store-credits/1', owner)).body).toEqual({
        ...credit,
        holderPhone: HOLDER.phone,
      });
      // No es plata cobrada: no suma en el día.
      expect((await get('/sales/summary')).body).toMatchObject({
        total: 20000,
        exchanges: { count: 1, collected: 0 },
      });
      expect((await get('/store-credits/2').expect(404)).body.code).toBe(
        'STORE_CREDIT_NOT_FOUND',
      );
      // Por nombre, con palabras en cualquier orden y sin tildes; el teléfono, solo la jefa.
      const byName = (q: string, token = employee) =>
        get(`/store-credits?q=${encodeURIComponent(q)}`, token).expect(200);
      expect((await byName('pruéba clienta')).body).toEqual({
        items: [credit],
        total: 1,
        page: 1,
        pageSize: 20,
      });
      expect((await byName('clienta', owner)).body.items[0].holderPhone).toBe(
        HOLDER.phone,
      );
      expect((await byName('otra')).body).toMatchObject({
        items: [],
        total: 0,
      });
      await get('/store-credits?q=%20').expect(400);
    });

    it('vencido: no queda nada disponible', async () => {
      const user = await prisma.user.findFirstOrThrow();
      await prisma.exchange.create({
        data: {
          userId: user.id,
          reason: 'x',
          returnedTotal: 100,
          deliveredTotal: 0,
          requestId: randomUUID(),
          requestHash: 'x',
          storeCredit: {
            create: {
              holderName: 'x',
              holderPhone: '000000',
              originalAmount: 100,
              expiresOn: toDateColumn('2026-01-10'),
              issuedById: user.id,
            },
          },
        },
      });
      expect((await get('/store-credits/1')).body).toMatchObject({
        status: 'EXPIRED',
        originalAmount: 100,
        availableAmount: 0,
      });
    });

    it('con saldo, nombre y teléfono obligatorios; sin saldo, no se guardan', async () => {
      const sale = await sell([[v.remeraM, 2]], 40000);
      const refund = (holder?: object) =>
        post(
          '/exchanges',
          confirm(swap(sale, []), { creditToIssue: 20000, holder }),
        );
      expect((await refund().expect(400)).body.message).toEqual([
        'Escribí el nombre de la clienta',
      ]);
      const bad = await refund({ name: ' ', phone: 'abc' }).expect(400);
      expect(bad.body.message).toEqual([
        'Escribí el nombre de la clienta',
        'Escribí un teléfono válido',
      ]);
      await post(
        '/exchanges',
        confirm(swap(sale, [[v.remeraL, 1]]), {
          holder: { name: '', phone: '' },
        }),
      ).expect(201);
      expect(await prisma.storeCredit.count()).toBe(0);
    });
  });

  describe('lo que no tiene cambio (CA-26.3, CA-26.9 y CA-26.10)', () => {
    const rejects = async (body: Body, status: number, code: string) => {
      const res = await post('/exchanges/preview', body).expect(status);
      expect(res.body.code).toBe(code);
      return res.body.message as string;
    };

    it('promoción, solo contado, precio por cantidad y Córdoba', async () => {
      const sales = [
        await sell([[v.promoM, 1]], 15000),
        await sell([[v.contadoM, 1]], 25000),
        await sell([[v.parM, 2]], 8000),
        await sell([[v.remeraM, 1]], 20000, { channel: 'CORDOBA' }),
      ];
      for (const sale of sales) {
        await rejects(swap(sale, [[v.topM, 1]]), 400, 'EXCHANGE_NOT_ALLOWED');
      }
    });

    it('venta inexistente, anulada o línea de otra venta', async () => {
      const sale = await sell([[v.remeraM, 1]], 20000);
      const other = await sell([[v.topM, 1]], 12000);
      await rejects(
        swap({ ...sale, saleId: 999 }, [[v.topM, 1]]),
        404,
        'SALE_NOT_FOUND',
      );
      await rejects(
        swap({ ...sale, lines: other.lines }, [[v.camperaM, 1]]),
        400,
        'EXCHANGE_NOT_ALLOWED',
      );
      await post(`/sales/${sale.saleId}/void`, { reason: 'x' }, owner);
      await rejects(swap(sale, [[v.topM, 1]]), 409, 'SALE_ALREADY_VOIDED');
    });

    it('fuera de plazo; un feriado cargado lo estira', async () => {
      const sale = await sell([[v.remeraM, 1]], 20000);
      await setSaleDate(sale.saleId, '2026-06-01');
      const message = await rejects(
        swap(sale, [[v.remeraL, 1]]),
        409,
        'EXCHANGE_EXPIRED',
      );
      expect(message).toBe('El plazo para cambiar venció el 11/06/2026');
      await prisma.closedDay.create({
        data: { date: toDateColumn('2026-06-03'), name: 'Feriado' },
      });
      const res = await get('/exchanges/candidates?q=R-01');
      expect(res.body.items[0]).toMatchObject({
        lastDay: '2026-06-12',
        status: 'EXPIRED',
      });
    });

    it('más unidades de las que quedan, o ya cambiadas', async () => {
      const sale = await sell([[v.remeraM, 2]], 40000);
      const body = (q: number) => swap(sale, [[v.remeraL, q]], {}, q);
      await rejects(body(3), 409, 'RETURN_QUANTITY_EXCEEDED');
      await post('/exchanges', confirm(body(2))).expect(201);
      await rejects(body(1), 409, 'RETURN_QUANTITY_EXCEEDED');
    });

    it('repetidos, la misma variante de los dos lados y entregas que no se pueden', async () => {
      const sale = await sell([[v.remeraM, 1]], 20000);
      const two: [number, number][] = [
        [v.topM, 1],
        [v.topM, 1],
      ];
      expect(await rejects(swap(sale, two), 400, 'DUPLICATE_ITEM')).toBe(
        'Esa prenda y talle ya están en el cambio',
      );
      await rejects(swap(sale, [[v.remeraM, 1]]), 400, 'SAME_VARIANT');
      await rejects(swap(sale, [[99999, 1]]), 400, 'VARIANT_NOT_AVAILABLE');
      await rejects(swap(sale, [[v.topM, 11]]), 409, 'INSUFFICIENT_STOCK');
      await rejects(
        swap(sale, [[v.contadoM, 1]], { priceList: 'CARD' }),
        400,
        'CASH_ONLY_ITEM',
      );
    });

    it('una "solo contado" se lleva pagando la diferencia con débito, no con crédito', async () => {
      const sale = await sell([[v.remeraM, 1]], 20000);
      const pay = (payment: object) =>
        post(
          '/exchanges',
          confirm(swap(sale, [[v.contadoM, 1]]), {
            amountDue: 5000,
            payments: [{ ...payment, amount: 5000 }],
          }),
        );
      const credit = await pay({ method: 'CREDIT', installments: 1 });
      expect(credit.status).toBe(400);
      expect(credit.body.code).toBe('CASH_ONLY_ITEM');
      await pay({ method: 'DEBIT' }).expect(201);
    });
  });

  describe('confirmar (CA-26.4 y CA-26.7)', () => {
    /** Nada se guardó: ni el cambio, ni lo devuelto. */
    async function nothingSaved(remera = 9) {
      expect(await prisma.exchange.count()).toBe(0);
      expect(await stockOf(v.remeraM)).toBe(remera);
      expect(
        await prisma.stockMovement.count({
          where: { exchangeId: { not: null } },
        }),
      ).toBe(0);
    }

    it('sin stock para la entrega no guarda tampoco la devolución', async () => {
      const sale = await sell([[v.remeraM, 1]], 20000);
      await prisma.productVariant.update({
        where: { id: v.remeraL },
        data: { stock: 0 },
      });
      const res = await post(
        '/exchanges',
        confirm(swap(sale, [[v.remeraL, 1]])),
      ).expect(409);
      expect(res.body.code).toBe('INSUFFICIENT_STOCK');
      await nothingSaved();
    });

    it('si cambió el precio, 409 y no guarda', async () => {
      const sale = await sell([[v.remeraM, 1]], 20000);
      const body = confirm(swap(sale, [[v.camperaM, 1]]), {
        amountDue: 10000,
        payments: [{ method: 'CASH', amount: 10000 }],
      });
      await prisma.product.updateMany({
        where: { code: 'C-01' },
        data: { cashPrice: 32000 },
      });
      const res = await post('/exchanges', body).expect(409);
      expect(res.body.code).toBe('EXCHANGE_QUOTE_CHANGED');
      await nothingSaved();
    });

    it('los pagos tienen que cerrar', async () => {
      const sale = await sell([[v.remeraM, 1]], 20000);
      const pay = async (payments: object[], extra: Body = {}) =>
        (
          await post(
            '/exchanges',
            confirm(swap(sale, [[v.camperaM, 1]]), {
              amountDue: 10000,
              payments,
              ...extra,
            }),
          ).expect(400)
        ).body;
      expect((await pay([])).message).toEqual(['Elegí el medio de pago']);
      expect(await pay([{ method: 'CASH', amount: 9000 }])).toMatchObject({
        code: 'PAYMENTS_TOTAL_MISMATCH',
      });
      expect(
        await pay([
          { method: 'CASH', amount: 5000 },
          { method: 'CASH', amount: 5000 },
        ]),
      ).toMatchObject({
        code: 'DUPLICATE_PAYMENT_METHOD',
        message: 'Ese medio de pago ya está en el cambio',
      });
      const mismatch = ['Los pagos no coinciden con la lista de precios'];
      expect(
        (await pay([{ method: 'CREDIT', amount: 10000, installments: 1 }]))
          .message,
      ).toEqual(mismatch);
      expect(
        (
          await pay([{ method: 'CASH', amount: 20500 }], {
            priceList: 'CARD',
            amountDue: 20500,
          })
        ).message,
      ).toEqual(mismatch);
      // Sin diferencia no se cobra nada.
      const free = await post(
        '/exchanges',
        confirm(swap(sale, [[v.remeraL, 1]]), {
          payments: [{ method: 'CASH', amount: 1 }],
        }),
      ).expect(400);
      expect(free.body.code).toBe('PAYMENTS_TOTAL_MISMATCH');
      await nothingSaved();
    });

    it('el mismo pedido otra vez, o dos veces a la vez, hace un solo cambio', async () => {
      const sale = await sell([[v.remeraM, 1]], 20000);
      const body = confirm(swap(sale, [[v.remeraL, 1]]));
      const [a, b] = await Promise.all([
        post('/exchanges', body),
        post('/exchanges', body),
      ]);
      const c = await post('/exchanges', body);
      expect([a.status, b.status, c.status]).toEqual([201, 201, 201]);
      expect(b.body).toEqual(a.body);
      expect(c.body).toEqual(a.body);
      expect(await prisma.exchange.count()).toBe(1);
      expect(await stockOf(v.remeraL)).toBe(9);

      const changed = { ...body, reason: 'Otro motivo' };
      const reused = await post('/exchanges', changed).expect(409);
      expect(reused.body.code).toBe('REQUEST_ID_REUSED');
      await post('/exchanges', body, owner).expect(409);
    });

    it('dos cambios a la vez de la misma unidad: uno solo (CA-26.3)', async () => {
      const sale = await sell([[v.remeraM, 1]], 20000);
      const body = swap(sale, [[v.remeraL, 1]]);
      const all = await Promise.all([
        post('/exchanges', confirm(body)),
        post('/exchanges', confirm(body)),
      ]);
      expect(all.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(all.find((r) => r.status === 409)!.body.code).toBe(
        'RETURN_QUANTITY_EXCEEDED',
      );
      expect(await stockOf(v.remeraM)).toBe(10);
    });

    it('la última unidad la piden un cambio y una venta a la vez: el stock no queda negativo', async () => {
      const sale = await sell([[v.remeraM, 1]], 20000);
      await prisma.productVariant.update({
        where: { id: v.remeraL },
        data: { stock: 1 },
      });
      const all = await Promise.all([
        post('/exchanges', confirm(swap(sale, [[v.remeraL, 1]]))),
        post('/sales', {
          items: [{ variantId: v.remeraL, quantity: 1 }],
          payments: [{ method: 'CASH', amount: 20000 }],
        }),
      ]);
      expect(all.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(await stockOf(v.remeraL)).toBe(0);
    });
  });

  describe('anular una venta con cambios (CA-26.11 y CA-26.13)', () => {
    it('no se puede, y el stock no se devuelve dos veces', async () => {
      const sale = await sell([[v.remeraM, 1]], 20000);
      await post('/exchanges', confirm(swap(sale, [[v.remeraL, 1]]))).expect(
        201,
      );
      const res = await post(
        `/sales/${sale.saleId}/void`,
        { reason: 'x' },
        owner,
      ).expect(409);
      expect(res.body).toMatchObject({
        code: 'SALE_HAS_EXCHANGE',
        message: 'Esa venta tiene un cambio y no se puede anular',
      });
      expect(await stockOf(v.remeraM)).toBe(10);
      expect((await get(`/sales/${sale.saleId}`)).body.status).toBe(
        'COMPLETED',
      );
    });

    it('anular y cambiar a la vez: gana uno solo', async () => {
      const sale = await sell([[v.remeraM, 1]], 20000);
      const all = await Promise.all([
        post('/exchanges', confirm(swap(sale, [[v.remeraL, 1]]))),
        post(`/sales/${sale.saleId}/void`, { reason: 'x' }, owner),
      ]);
      expect(all.filter((r) => r.status === 409)).toHaveLength(1);
      expect(await stockOf(v.remeraM)).toBe(10);
    });
  });

  describe('permisos, datos y validaciones (CA-26.8)', () => {
    it('pide sesión, y ninguna respuesta lleva costo ni recargo', async () => {
      await http().get('/api/exchanges/candidates?q=R-01').expect(401);
      await http().post('/api/exchanges').send({}).expect(401);
      await http().get('/api/store-credits/1').expect(401);
      await http().get('/api/store-credits?q=x').expect(401);
      const sale = await sell([[v.remeraM, 1]], 20000);
      const body = swap(sale, [[v.remeraL, 1]]);
      const all = [
        await get('/exchanges/candidates?q=R-01'),
        await post('/exchanges/preview', body),
        await post('/exchanges', confirm(body)),
        await get('/exchanges/1'),
      ];
      expect(JSON.stringify(all.map((r) => r.body))).not.toMatch(
        /cost|surcharge/i,
      );
      expect((await get('/exchanges/2').expect(404)).body.code).toBe(
        'EXCHANGE_NOT_FOUND',
      );
    });

    it('valida el cuerpo con sus mensajes', async () => {
      const base = {
        saleId: 1,
        returns: [{ saleItemId: 1, quantity: 1 }],
        deliveries: [],
        priceList: null,
      };
      const cases: [Body, string][] = [
        [{ returns: [] }, 'Elegí qué devuelve'],
        [{ saleId: null }, 'Elegí qué devuelve'],
        [
          { returns: [{ saleItemId: 1, quantity: 0 }] },
          'La cantidad tiene que ser un entero de 1 a 999',
        ],
        [
          { saleId: null, returns: [{ variantId: 1, quantity: 1 }] },
          'Escribí cuánto se pagó por la prenda',
        ],
        [
          { deliveries: [{ variantId: 1, quantity: 1 }] },
          'Elegí la lista de precios',
        ],
        [{ priceList: 'CASH' }, 'Elegí la lista de precios'],
        [
          {
            returns: Array.from({ length: 51 }, (_, i) => ({
              saleItemId: i + 1,
              quantity: 1,
            })),
          },
          'El cambio puede tener hasta 50 líneas',
        ],
      ];
      for (const [extra, message] of cases) {
        const res = await post('/exchanges/preview', { ...base, ...extra });
        expect(res.status).toBe(400);
        expect(res.body.code).toBe('VALIDATION_ERROR');
        expect(res.body.message).toContain(message);
      }
      const res = await post(
        '/exchanges',
        confirm(base, { requestId: 'x', reason: ' ' }),
      ).expect(400);
      expect(res.body.message).toEqual(
        expect.arrayContaining([
          'Falta el identificador del pedido',
          'Escribí el motivo',
        ]),
      );
    });

    it('los cambios no se editan ni se borran (RNF-09)', async () => {
      const sale = await sell([[v.remeraM, 1]], 20000);
      await post('/exchanges', confirm(swap(sale, [[v.remeraL, 1]]))).expect(
        201,
      );
      await expect(
        prisma.exchange.updateMany({ data: { reason: 'x' } }),
      ).rejects.toThrow();
      await expect(prisma.exchangeReturn.deleteMany()).rejects.toThrow();
    });
  });
});

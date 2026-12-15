import type { INestApplication } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import request, { type Response } from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import {
  createTestApp,
  createUser,
  PASSWORD,
  resetDatabase,
  seedCatalog,
} from './e2e-app.js';

interface VariantRow {
  size: { label: string };
  color: string;
  stock: number;
  active: boolean;
  status: string;
}
interface ProductRow {
  code: string;
  name: string;
  totalStock: number;
  variants: VariantRow[];
}

const codes = (res: Response) =>
  (res.body.items as ProductRow[]).map((p) => p.code);

// HU-05: ver stock por talle con filtros y búsqueda (RF-11, RNF-02; contrato S2 §3.3.1).
describe('Listado de stock (HU-05)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: string;
  let employee: string;
  let sizes: Record<string, number>;
  let remeras: number;
  let jeans: number;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const asOwner = (path: string) =>
    http().get(path).set('Authorization', `Bearer ${owner}`);
  const asEmployee = (path: string) =>
    http().get(path).set('Authorization', `Bearer ${employee}`);

  async function login(username: string) {
    const res = await http()
      .post('/api/auth/login')
      .send({ username, password: PASSWORD });
    return res.body.accessToken as string;
  }

  /** Crea una prenda con sus variantes directo en la base (los datos son ficticios). */
  async function product(
    code: string,
    name: string,
    categoryId: number,
    variants: {
      size: string;
      color?: string;
      stock: number;
      active?: boolean;
    }[],
    extra: { active?: boolean } = {},
  ) {
    return prisma.product.create({
      data: {
        code,
        name,
        categoryId,
        cost: 5000,
        cashPrice: 10000,
        cardPrice: 13500,
        cardSurchargePct: 35,
        active: extra.active ?? true,
        variants: {
          create: variants.map((v) => ({
            sizeId: sizes[v.size],
            color: v.color ?? '',
            stock: v.stock,
            active: v.active ?? true,
          })),
        },
      },
    });
  }

  beforeEach(async () => {
    await resetDatabase(prisma);
    await seedCatalog(prisma);
    await createUser(prisma, 'jefa', UserRole.OWNER);
    await createUser(prisma, 'zoe', UserRole.EMPLOYEE);
    owner = await login('jefa');
    employee = await login('zoe');
    sizes = Object.fromEntries(
      (await prisma.size.findMany()).map((s) => [s.label, s.id]),
    );
    remeras = (await prisma.category.create({ data: { name: 'Remeras' } })).id;
    jeans = (await prisma.category.create({ data: { name: 'Jeans' } })).id;

    await product('R-02', 'Remera lisa', remeras, [
      { size: 'S', color: 'Negro', stock: 3 },
      { size: 'M', color: 'Negro', stock: 1 },
      { size: 'M', color: 'Blanco', stock: 0 },
      { size: 'L', color: 'Rojo', stock: 0, active: false },
    ]);
    await product('R-01', 'Remera lisa', remeras, [
      { size: 'XL', color: 'Azul', stock: 5 },
    ]);
    await product('J-01', 'Pantalón mom', jeans, [
      { size: '40', stock: 2 },
      { size: '42', stock: 4 },
    ]);
    await product('J-02', 'Jean 100% algodón', jeans, []);
    await product('V-01', 'Vestido viejo', remeras, [{ size: 'S', stock: 7 }], {
      active: false,
    });
  });

  it('las dos ven el stock por prenda, talle y color, ordenado por nombre y código (CA-05.1)', async () => {
    for (const as of [asOwner, asEmployee]) {
      const res = await as('/api/products').expect(200);
      expect(res.body).toMatchObject({
        total: 4,
        page: 1,
        pageSize: 30,
        lowStockThreshold: 2,
      });
      // "Jean 100%…" < "Pantalón…" < "Remera lisa" (R-01 antes que R-02).
      expect(codes(res)).toEqual(['J-02', 'J-01', 'R-01', 'R-02']);
      const remera = res.body.items[3] as ProductRow;
      // Solo las variantes activas, por talle (sortOrder) y color.
      expect(
        remera.variants.map((v) => [v.size.label, v.color, v.stock, v.status]),
      ).toEqual([
        ['S', 'Negro', 3, 'OK'],
        ['M', 'Blanco', 0, 'OUT'],
        ['M', 'Negro', 1, 'LOW'],
      ]);
      expect(remera.totalStock).toBe(4);
      // Una prenda sin variantes aparece con variants: [].
      expect(res.body.items[0]).toMatchObject({ code: 'J-02', variants: [] });
    }
  });

  it('a la empleada no le llegan costo ni % pero sí los precios (CA-05.6, RF-19)', async () => {
    const res = await asEmployee('/api/products').expect(200);
    for (const item of res.body.items) {
      expect(Object.keys(item)).not.toContain('cost');
      expect(Object.keys(item)).not.toContain('cardSurchargePct');
      expect(item).toMatchObject({
        cashPrice: 10000,
        cardPrice: 13500,
        promoPrice: null,
      });
    }
    const asJefa = await asOwner('/api/products').expect(200);
    expect(asJefa.body.items[0]).toMatchObject({
      cost: 5000,
      cardSurchargePct: 35,
    });
  });

  it('filtra por categoría (CA-05.2)', async () => {
    const res = await asEmployee(`/api/products?categoryId=${jeans}`).expect(
      200,
    );
    expect(codes(res)).toEqual(['J-02', 'J-01']);
    expect(
      (await asEmployee('/api/products?categoryId=9999').expect(200)).body,
    ).toMatchObject({ items: [], total: 0 });
  });

  it('filtra por talle: solo las prendas que lo tienen y solo esas variantes; totalStock sigue completo (CA-05.2)', async () => {
    const res = await asEmployee(`/api/products?sizeId=${sizes['M']}`).expect(
      200,
    );
    expect(codes(res)).toEqual(['R-02']);
    const remera = res.body.items[0] as ProductRow;
    expect(remera.variants.map((v) => [v.size.label, v.color])).toEqual([
      ['M', 'Blanco'],
      ['M', 'Negro'],
    ]);
    expect(remera.totalStock).toBe(4);
    expect(res.body.total).toBe(1);
  });

  it('filtra por color sin importar mayúsculas, y combina con el talle (CA-05.2)', async () => {
    const res = await asEmployee('/api/products?color=%20negro%20').expect(200);
    expect(codes(res)).toEqual(['R-02']);
    expect(
      (res.body.items[0] as ProductRow).variants.map((v) => v.size.label),
    ).toEqual(['S', 'M']);

    const both = await asEmployee(
      `/api/products?color=NEGRO&sizeId=${sizes['S']}`,
    ).expect(200);
    expect(
      (both.body.items[0] as ProductRow).variants.map((v) => v.size.label),
    ).toEqual(['S']);
    // El color es exacto, no "contiene".
    expect(
      (await asEmployee('/api/products?color=neg').expect(200)).body.total,
    ).toBe(0);
  });

  it('filtra las variantes sin color con noColor (§8 #19)', async () => {
    const res = await asEmployee('/api/products?noColor=true').expect(200);
    expect(codes(res)).toEqual(['J-01']);
    expect(
      (res.body.items[0] as ProductRow).variants.map((v) => v.color),
    ).toEqual(['', '']);
    // La jefa con las dadas de baja ve también el vestido sin color.
    expect(
      codes(await asOwner('/api/products?noColor=true&includeInactive=true')),
    ).toEqual(['J-01', 'V-01']);
    // Con un color además, no puede haber nada.
    expect(
      (await asEmployee('/api/products?noColor=true&color=negro')).body.total,
    ).toBe(0);
    expect((await asEmployee('/api/products?noColor=false')).body.total).toBe(
      4,
    );
  });

  it('busca por nombre o código, sin mayúsculas; los acentos cuentan y % es texto (CA-05.3, #13)', async () => {
    expect(codes(await asEmployee('/api/products?q=REMERA'))).toEqual([
      'R-01',
      'R-02',
    ]);
    expect(codes(await asEmployee('/api/products?q=j-0'))).toEqual([
      'J-02',
      'J-01',
    ]);
    expect(codes(await asEmployee('/api/products?q=pantalón'))).toEqual([
      'J-01',
    ]);
    expect(codes(await asEmployee('/api/products?q=pantalon'))).toEqual([]);
    expect(codes(await asEmployee('/api/products?q=100%25'))).toEqual(['J-02']);
    expect(codes(await asEmployee('/api/products?q=%25'))).toEqual(['J-02']);
    expect(codes(await asEmployee('/api/products?q=_'))).toEqual([]);
    expect(codes(await asEmployee('/api/products?q=%5C'))).toEqual([]);
    // Vacío o con espacios: no filtra.
    expect((await asEmployee('/api/products?q=%20%20')).body.total).toBe(4);
  });

  it('la jefa ve lo dado de baja con includeInactive; la empleada nunca (#14)', async () => {
    const res = await asOwner('/api/products?includeInactive=true').expect(200);
    expect(codes(res)).toEqual(['J-02', 'J-01', 'R-01', 'R-02', 'V-01']);
    const remera = res.body.items[3] as ProductRow;
    expect(remera.variants).toHaveLength(4);
    // totalStock suma solo las activas.
    expect(remera.totalStock).toBe(4);
    expect(res.body.items[4]).toMatchObject({ active: false, totalStock: 7 });

    const conTalle = await asOwner(
      `/api/products?includeInactive=true&sizeId=${sizes['L']}`,
    ).expect(200);
    expect(codes(conTalle)).toEqual(['R-02']);

    const empleada = await asEmployee(
      `/api/products?includeInactive=true&sizeId=${sizes['L']}`,
    ).expect(200);
    expect(empleada.body.total).toBe(0);
    expect(
      (await asEmployee('/api/products?includeInactive=true')).body.total,
    ).toBe(4);
  });

  it('pagina por prenda, de a 30 por defecto y hasta 100 (#12)', async () => {
    const p1 = await asEmployee('/api/products?pageSize=3').expect(200);
    expect(p1.body).toMatchObject({ total: 4, page: 1, pageSize: 3 });
    expect(codes(p1)).toEqual(['J-02', 'J-01', 'R-01']);
    const p2 = await asEmployee('/api/products?pageSize=3&page=2').expect(200);
    expect(codes(p2)).toEqual(['R-02']);
    const lejos = await asEmployee('/api/products?page=50').expect(200);
    expect(lejos.body).toMatchObject({ items: [], total: 4, page: 50 });
  });

  // HU-06: poco stock y agotadas (RF-12; contrato S2 §3.3.1 y §8 #15). El mínimo del local arranca en 2.
  const variantsOf = (res: Response) =>
    (res.body.items as ProductRow[]).map((p) => [
      p.code,
      p.variants.map((v) => `${v.size.label}${v.color ? ' ' + v.color : ''}`),
    ]);

  it('filtra solo lo agotado: las variantes con stock 0 (CA-06.1)', async () => {
    const res = await asEmployee('/api/products?stockStatus=OUT').expect(200);
    expect(variantsOf(res)).toEqual([['R-02', ['M Blanco']]]);
    expect(res.body.items[0]).toMatchObject({ totalStock: 4 });
    expect((res.body.items[0] as ProductRow).variants[0].status).toBe('OUT');
    // Con las dadas de baja, la jefa ve también el talle dado de baja (que siempre queda en 0).
    const owner = await asOwner(
      '/api/products?stockStatus=OUT&includeInactive=true',
    ).expect(200);
    expect(variantsOf(owner)).toEqual([['R-02', ['M Blanco', 'L Rojo']]]);
  });

  it('filtra lo que tiene poco stock: 0 < stock ≤ mínimo (CA-06.2)', async () => {
    const res = await asEmployee('/api/products?stockStatus=LOW').expect(200);
    expect(variantsOf(res)).toEqual([
      ['J-01', ['40']],
      ['R-02', ['M Negro']],
    ]);
    for (const p of res.body.items as ProductRow[]) {
      expect(p.variants.every((v) => v.status === 'LOW')).toBe(true);
    }
  });

  it('lista poco stock y agotadas juntas, y combina con los otros filtros (CA-06.3)', async () => {
    const res = await asEmployee('/api/products?stockStatus=LOW_OR_OUT').expect(
      200,
    );
    expect(variantsOf(res)).toEqual([
      ['J-01', ['40']],
      ['R-02', ['M Blanco', 'M Negro']],
    ]);
    expect(res.body.total).toBe(2);
    expect(
      variantsOf(
        await asEmployee(
          `/api/products?stockStatus=LOW_OR_OUT&categoryId=${jeans}`,
        ),
      ),
    ).toEqual([['J-01', ['40']]]);
    expect(
      variantsOf(
        await asEmployee('/api/products?stockStatus=LOW_OR_OUT&color=negro'),
      ),
    ).toEqual([['R-02', ['M Negro']]]);
    expect(
      variantsOf(
        await asEmployee(`/api/products?stockStatus=OUT&sizeId=${sizes['S']}`),
      ),
    ).toEqual([]);
  });

  it('cuando la jefa cambia el mínimo, cambian el estado y el filtro (CA-06.2, §3.6.2)', async () => {
    await http()
      .patch('/api/settings')
      .set('Authorization', `Bearer ${owner}`)
      .send({ lowStockThreshold: 3 })
      .expect(200);
    const res = await asEmployee('/api/products?stockStatus=LOW').expect(200);
    expect(variantsOf(res)).toEqual([
      ['J-01', ['40']],
      ['R-02', ['S Negro', 'M Negro']],
    ]);
    // La empleada recibe el mínimo nuevo, para la leyenda.
    expect(res.body.lowStockThreshold).toBe(3);

    // Con el mínimo en 0 no hay poco stock: queda solo lo agotado.
    await http()
      .patch('/api/settings')
      .set('Authorization', `Bearer ${owner}`)
      .send({ lowStockThreshold: 0 })
      .expect(200);
    expect((await asEmployee('/api/products?stockStatus=LOW')).body.total).toBe(
      0,
    );
    expect(
      variantsOf(await asEmployee('/api/products?stockStatus=LOW_OR_OUT')),
    ).toEqual([['R-02', ['M Blanco']]]);
    const all = await asEmployee('/api/products?q=r-02').expect(200);
    expect(
      (all.body.items[0] as ProductRow).variants.map((v) => v.status),
    ).toEqual(['OK', 'OUT', 'OK']);
  });

  it('valida el query (§3.3.1)', async () => {
    for (const query of [
      'page=0',
      'page=abc',
      'page=1.5',
      'pageSize=0',
      'pageSize=101',
      'categoryId=abc',
      'sizeId=-1',
      'includeInactive=si',
      'noColor=si',
      'stockStatus=otro',
      'stockStatus=low',
      'otro=1',
      'q=a&q=b',
    ]) {
      const res = await asOwner(`/api/products?${query}`);
      expect({ query, status: res.status, code: res.body.code }).toEqual({
        query,
        status: 400,
        code: 'VALIDATION_ERROR',
      });
    }
    await asOwner('/api/products?pageSize=100&includeInactive=false').expect(
      200,
    );
  });

  it('lista los colores cargados para el filtro, sin repetir ni contar lo dado de baja (HU-05)', async () => {
    // "negro" en minúscula se junta con "Negro", que se usa más.
    await product('R-03', 'Remera rayada', remeras, [
      { size: 'S', color: 'negro', stock: 1 },
      { size: 'M', color: 'Verde', stock: 0, active: false },
    ]);
    await product(
      'V-02',
      'Vestido azul',
      remeras,
      [{ size: 'S', color: 'Celeste', stock: 2 }],
      {
        active: false,
      },
    );
    for (const as of [asOwner, asEmployee]) {
      const res = await as('/api/products/colors').expect(200);
      // Sin Rojo ni Verde (variantes de baja), sin Celeste (prenda de baja) y sin "" (sin color).
      expect(res.body).toEqual(['Azul', 'Blanco', 'Negro']);
    }
    await http().get('/api/products/colors').expect(401);
  });

  it('responde en 3 segundos o menos con 700 prendas de 6 talles (CA-05.4, RNF-02)', async () => {
    await prisma.product.createMany({
      data: Array.from({ length: 700 }, (_, i) => ({
        code: `P-${String(i).padStart(4, '0')}`,
        name: `Prenda de prueba ${i}`,
        categoryId: i % 2 ? remeras : jeans,
        cost: 5000,
        cashPrice: 10000,
        cardPrice: 13500,
        cardSurchargePct: 35,
      })),
    });
    const ids = await prisma.product.findMany({
      where: { code: { startsWith: 'P-' } },
      select: { id: true },
    });
    const labels = ['S', 'M', 'L', 'XL', '40', '42'];
    await prisma.productVariant.createMany({
      data: ids.flatMap(({ id }, i) =>
        labels.map((label, j) => ({
          productId: id,
          sizeId: sizes[label],
          color: j % 2 ? 'Negro' : 'Blanco',
          stock: (i + j) % 5,
        })),
      ),
    });

    for (const path of [
      '/api/products?pageSize=100',
      '/api/products?q=prueba&pageSize=100&page=5',
      `/api/products?sizeId=${sizes['M']}&color=negro`,
      `/api/products?categoryId=${remeras}&pageSize=100`,
      '/api/products?stockStatus=LOW_OR_OUT&pageSize=100',
    ]) {
      const start = Date.now();
      const res = await asEmployee(path).expect(200);
      const ms = Date.now() - start;
      expect({ path, ms: ms <= 3000 }).toEqual({ path, ms: true });
      expect(res.body.items.length).toBeGreaterThan(0);
    }
  });
});

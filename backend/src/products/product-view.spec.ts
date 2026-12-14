import { Prisma, SizeKind, UserRole } from '@prisma/client';
import {
  stockStatus,
  toProductView,
  type ProductWithRelations,
} from './product-view.js';

const d = (v: number) => new Prisma.Decimal(v);
const size = { id: 1, label: 'S', kind: SizeKind.LETTER, sortOrder: 2 };
const variant = (id: number, stock: number, active = true) => ({
  id,
  productId: 1,
  sizeId: 1,
  color: '',
  stock,
  active,
  createdAt: new Date(),
  updatedAt: new Date(),
  size,
});

const product = {
  id: 1,
  code: 'CB-01',
  name: 'Remera',
  categoryId: 1,
  category: { id: 1, name: 'Remeras' },
  cost: d(5000),
  cashPrice: d(12000),
  cardPrice: d(16200),
  promoPrice: null,
  cardSurchargePct: d(35),
  active: true,
  createdAt: new Date(),
  updatedAt: new Date(),
  variants: [variant(1, 5), variant(2, 0, false), variant(3, 2)],
} as unknown as ProductWithRelations;

describe('stockStatus (contrato S2 §8 #15, mínimo 2)', () => {
  it.each([
    [0, 'OUT'],
    [1, 'LOW'],
    [2, 'LOW'],
    [3, 'OK'],
  ])('stock %p es %s', (stock, expected) => {
    expect(stockStatus(stock, 2)).toBe(expected);
  });
});

describe('toProductView (RF-19)', () => {
  it('a la jefa le manda costo, % y todas las variantes', () => {
    const view = toProductView(product, UserRole.OWNER, 2);
    expect(view).toMatchObject({ cost: 5000, cardSurchargePct: 35 });
    expect(view.variants.map((v) => v.id)).toEqual([1, 2, 3]);
  });

  it('a la empleada no le manda las claves de costo ni %, ni las variantes dadas de baja', () => {
    const view = toProductView(product, UserRole.EMPLOYEE, 2);
    expect('cost' in view).toBe(false);
    expect('cardSurchargePct' in view).toBe(false);
    expect(view.variants.map((v) => v.id)).toEqual([1, 3]);
  });

  it('suma en totalStock solo las variantes activas y marca el estado de cada una', () => {
    const view = toProductView(product, UserRole.OWNER, 2);
    expect(view.totalStock).toBe(7);
    expect(view.variants.map((v) => v.status)).toEqual(['OK', 'OUT', 'LOW']);
  });

  it('un costo null y una promo null salen como null', () => {
    const view = toProductView(
      { ...product, cost: null } as unknown as ProductWithRelations,
      UserRole.OWNER,
      2,
    );
    expect(view).toMatchObject({ cost: null, promoPrice: null });
  });
});

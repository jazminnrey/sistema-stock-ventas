import { Prisma, UserRole, type SizeKind } from '@prisma/client';

export type StockStatus = 'OK' | 'LOW' | 'OUT';

/** Contrato S2 §2. */
export interface VariantView {
  id: number;
  size: { id: number; label: string; kind: SizeKind; sortOrder: number };
  color: string;
  stock: number;
  active: boolean;
  status: StockStatus;
}

export interface ProductPublic {
  id: number;
  code: string;
  name: string;
  category: { id: number; name: string };
  cashPrice: number;
  cardPrice: number;
  promoPrice: number | null;
  active: boolean;
  totalStock: number;
  variants: VariantView[];
}

export interface ProductOwner extends ProductPublic {
  cost: number | null;
  cardSurchargePct: number;
}

/** Lo que hay que traer de la base para armar una prenda. */
export const productInclude = {
  category: { select: { id: true, name: true } },
  variants: {
    include: { size: true },
    orderBy: [{ size: { sortOrder: 'asc' } }, { color: 'asc' }],
  },
} satisfies Prisma.ProductInclude;

export type ProductWithRelations = Prisma.ProductGetPayload<{
  include: typeof productInclude;
}>;

type VariantWithSize = ProductWithRelations['variants'][number];

/** `OUT` con stock 0; `LOW` con 0 < stock ≤ mínimo; si no, `OK` (contrato S2 §8 #15). */
export function stockStatus(
  stock: number,
  lowStockThreshold: number,
): StockStatus {
  if (stock === 0) return 'OUT';
  if (stock <= lowStockThreshold) return 'LOW';
  return 'OK';
}

export function toVariantView(
  variant: VariantWithSize,
  lowStockThreshold: number,
): VariantView {
  return {
    id: variant.id,
    size: {
      id: variant.size.id,
      label: variant.size.label,
      kind: variant.size.kind,
      sortOrder: variant.size.sortOrder,
    },
    color: variant.color,
    stock: variant.stock,
    active: variant.active,
    status: stockStatus(variant.stock, lowStockThreshold),
  };
}

const money = (value: Prisma.Decimal) => value.toNumber();

/**
 * Arma la prenda según el rol (RF-19). A una empleada le llega `ProductPublic`: las claves `cost`
 * y `cardSurchargePct` no existen en su respuesta, y solo ve las variantes activas.
 */
export function toProductView(
  product: ProductWithRelations,
  role: UserRole,
  lowStockThreshold: number,
  /**
   * Stock de todas las variantes activas. Hace falta pasarlo cuando `product.variants` viene filtrado
   * (listado con filtro de talle o color, §3.3.1); si no, se suma de `product.variants`.
   */
  totalStock?: number,
): ProductPublic | ProductOwner {
  const isOwner = role === UserRole.OWNER;
  const variants = isOwner
    ? product.variants
    : product.variants.filter((v) => v.active);
  const view: ProductPublic = {
    id: product.id,
    code: product.code,
    name: product.name,
    category: product.category,
    cashPrice: money(product.cashPrice),
    cardPrice: money(product.cardPrice),
    promoPrice: product.promoPrice === null ? null : money(product.promoPrice),
    active: product.active,
    totalStock:
      totalStock ??
      product.variants
        .filter((v) => v.active)
        .reduce((sum, v) => sum + v.stock, 0),
    variants: variants.map((v) => toVariantView(v, lowStockThreshold)),
  };
  if (!isOwner) return view;
  return {
    ...view,
    cost: product.cost === null ? null : money(product.cost),
    cardSurchargePct: money(product.cardSurchargePct),
  };
}

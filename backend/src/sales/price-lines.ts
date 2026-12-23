import { HttpStatus } from '@nestjs/common';
import { PriceList, Prisma } from '@prisma/client';
import { ApiException } from '../common/api-exception.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { SaleItemInputDto } from './dto/create-sale.dto.js';
import { cashOnlyError, priceItems, type QuantityPrice } from './pricing.js';

/** Variante que se vende, con su prenda y talle. */
export interface SaleVariant {
  id: number;
  stock: number;
  active: boolean;
  color: string;
  productId: number;
  productCode: string;
  productActive: boolean;
  productName: string;
  sizeId: number;
  cashPrice: Prisma.Decimal;
  cardPrice: Prisma.Decimal | null;
  promoPrice: Prisma.Decimal | null;
  cashOnly: boolean;
  quantityPrices: QuantityPrice[];
  sizeLabel: string;
}

/** Como llega de la consulta: el JSON trae los montos como texto, para no perder decimales. */
type SaleVariantRow = Omit<SaleVariant, 'quantityPrices'> & {
  quantityPrices: { quantity: number; totalPrice: string }[];
};

type Db = Pick<PrismaService, '$queryRaw'>;

/** Bloquea las variantes en orden de id (S3 §8 #12), para que dos operaciones a la vez no se crucen. */
export async function lockVariants(db: Db, variantIds: number[]) {
  const ids = [...new Set(variantIds)].sort((a, b) => a - b);
  if (ids.length === 0) return;
  await db.$queryRaw`
    SELECT id FROM product_variants WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
}

/**
 * Reglas 1 a 3 de §3.2 (más la de "solo contado" de S4 §3.11.1, entre la 2 y la 3) y el precio de cada
 * línea (§8 #1, #3 y #5; S4 §3.11.2). `cashOnlyAllowed`: si los medios aceptan prendas "solo contado". Con
 * `lock`, bloquea las variantes en orden de id dentro de la transacción (§8 #12).
 */
export async function priceLines(
  db: Db,
  items: SaleItemInputDto[],
  priceList: PriceList,
  cashOnlyAllowed: boolean,
  lock: boolean,
) {
  const lines = await loadLines(db, items, lock);
  // 2 bis. Una prenda "solo contado" se paga solo con efectivo o QR (S4 §3.11.1, CA-29.4).
  const notAllowed = cashOnlyAllowed
    ? null
    : cashOnlyError(lines.map((l) => l.variant));
  if (notAllowed) throw notAllowed;
  checkStock(lines);
  return priceItems(lines, priceList);
}

/** 3. Stock suficiente (RF-22). */
export function checkStock(
  lines: { quantity: number; variant: SaleVariant }[],
) {
  for (const { variant, quantity } of lines) {
    if (variant.stock < quantity) throw insufficientStock(variant);
  }
}

/** Reglas 1 y 2 de §3.2. Una sola consulta trae variante, prenda, precios por cantidad y talle. */
export async function loadLines(
  db: Db,
  items: SaleItemInputDto[],
  lock: boolean,
) {
  const ids = [...new Set(items.map((i) => i.variantId))].sort((a, b) => a - b);
  const rows = await db.$queryRaw<SaleVariantRow[]>`
    SELECT v.id, v.stock, v.active, v.color,
           p.id AS "productId", p.code AS "productCode",
           p.active AS "productActive", p.name AS "productName",
           p.cash_price AS "cashPrice", p.card_price AS "cardPrice",
           p.promo_price AS "promoPrice", p.cash_only AS "cashOnly",
           COALESCE((
             SELECT json_agg(json_build_object(
               'quantity', q.quantity, 'totalPrice', q.total_price::text))
             FROM product_quantity_prices q
             WHERE q.product_id = p.id
           ), '[]'::json) AS "quantityPrices",
           s.id AS "sizeId", s.label AS "sizeLabel"
    FROM product_variants v
    JOIN products p ON p.id = v.product_id
    JOIN sizes s ON s.id = v.size_id
    WHERE v.id IN (${Prisma.join(ids)})
    ORDER BY v.id
    ${lock ? Prisma.sql`FOR UPDATE OF v` : Prisma.empty}`;
  const variants = new Map(
    rows.map((row): [number, SaleVariant] => [
      row.id,
      {
        ...row,
        quantityPrices: row.quantityPrices.map((q) => ({
          quantity: q.quantity,
          totalPrice: new Prisma.Decimal(q.totalPrice),
        })),
      },
    ]),
  );

  // 1. Variante existente, activa y de una prenda activa (RF-09).
  const lines = items.map((item) => {
    const variant = variants.get(item.variantId);
    if (!variant?.active || !variant.productActive) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VARIANT_NOT_AVAILABLE',
        'Esa prenda o talle ya no está disponible',
      );
    }
    return { quantity: item.quantity, variant };
  });
  // 2. La misma variante en dos líneas.
  if (ids.length !== items.length) {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'DUPLICATE_ITEM',
      'Esa prenda y talle ya están en la venta',
    );
  }
  return lines;
}

/** 409 INSUFFICIENT_STOCK: "No alcanza el stock de {prenda} talle {talle}{ color}: quedan {n}". */
export function insufficientStock(variant: SaleVariant): ApiException {
  const color = variant.color === '' ? '' : ` ${variant.color}`;
  return new ApiException(
    HttpStatus.CONFLICT,
    'INSUFFICIENT_STOCK',
    `No alcanza el stock de ${variant.productName} talle ${variant.sizeLabel}${color}: quedan ${variant.stock}`,
  );
}

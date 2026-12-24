import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user.js';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Page } from '../products/products.service.js';
import type {
  CreateStockMovementDto,
  StockMovementItemDto,
} from './dto/create-stock-movement.dto.js';
import type { ListStockMovementsQuery } from './dto/list-stock-movements.query.js';
import {
  STOCK_MOVEMENT_SELECT,
  type StockMovementView,
  toStockMovementView,
} from './stock-movement-view.js';

/** Argentina no tiene horario de verano: siempre UTC−3. */
const AR_OFFSET = '-03:00';
const DAY_MS = 24 * 60 * 60 * 1000;

/** Variante bloqueada para el movimiento, con lo que hace falta para las reglas y el mensaje del 409. */
export interface LockedVariant {
  id: number;
  stock: number;
  active: boolean;
  color: string;
  productActive: boolean;
  productName: string;
  sizeLabel: string;
}

/** Una línea ya revisada: cuánto cambia y con cuánto queda la variante. */
export interface PlannedLine {
  variantId: number;
  quantity: number;
  stockAfter: number;
}

/**
 * Reglas 1 a 3 del contrato S4 §3.1, en ese orden, sobre las variantes ya bloqueadas. No toca la base:
 * devuelve, en el orden del pedido, el stock con que queda cada variante.
 */
export function planMovements(
  items: Pick<StockMovementItemDto, 'variantId' | 'quantity'>[],
  variants: Map<number, LockedVariant>,
): PlannedLine[] {
  // 1. Variante existente, activa y de una prenda activa (§8 #4, CA-12.7).
  const lines = items.map((item) => {
    const variant = variants.get(item.variantId);
    if (!variant?.active || !variant.productActive) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VARIANT_NOT_AVAILABLE',
        'Esa prenda o talle ya no está disponible',
      );
    }
    return { variant, quantity: item.quantity };
  });
  // 2. La misma variante en dos líneas.
  if (new Set(items.map((i) => i.variantId)).size !== items.length) {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'DUPLICATE_ITEM',
      'Esa prenda y talle ya están en la lista',
    );
  }
  // 3. Ningún stock queda negativo (§8 #3, RNF-08, CA-12.3).
  return lines.map(({ variant, quantity }) => {
    const stockAfter = variant.stock + quantity;
    if (stockAfter < 0) throw insufficientStock(variant);
    return { variantId: variant.id, quantity, stockAfter };
  });
}

/** 409 INSUFFICIENT_STOCK: "No alcanza el stock de {prenda} talle {talle}{ color}: quedan {n}". */
function insufficientStock(variant: LockedVariant): ApiException {
  const color = variant.color === '' ? '' : ` ${variant.color}`;
  return new ApiException(
    HttpStatus.CONFLICT,
    'INSUFFICIENT_STOCK',
    `No alcanza el stock de ${variant.productName} talle ${variant.sizeLabel}${color}: quedan ${variant.stock}`,
  );
}

/** Ingresos, ajustes, retiros de la jefa y su historial (RF-13, RF-14; contrato S4 §3.1 y §3.2). */
@Injectable()
export class StockMovementsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * POST /stock-movements (§3.1). Todo en una transacción (RNF-08): si una línea falla, no cambia ningún
   * stock ni queda ningún movimiento. Las variantes se bloquean en orden de id antes de leer el stock, como
   * al vender (S3 §8 #12), así una venta y un ajuste a la vez no se cruzan.
   */
  async create(
    dto: CreateStockMovementDto,
    actor: AuthUser,
  ): Promise<StockMovementView[]> {
    return this.prisma.$transaction(async (tx) => {
      const ids = [...new Set(dto.items.map((i) => i.variantId))].sort(
        (a, b) => a - b,
      );
      const rows = await tx.$queryRaw<LockedVariant[]>`
        SELECT v.id, v.stock, v.active, v.color,
               p.active AS "productActive", p.name AS "productName",
               s.label AS "sizeLabel"
        FROM product_variants v
        JOIN products p ON p.id = v.product_id
        JOIN sizes s ON s.id = v.size_id
        WHERE v.id IN (${Prisma.join(ids)})
        ORDER BY v.id
        FOR UPDATE OF v`;
      const variants = new Map(rows.map((row) => [row.id, row]));
      const planned = planMovements(dto.items, variants);

      const views: StockMovementView[] = [];
      for (const line of planned) {
        // Condicional (stock sin carreras): con la fila bloqueada no debería fallar nunca.
        const { count } = await tx.productVariant.updateMany({
          where: {
            id: line.variantId,
            stock: { gte: Math.max(0, -line.quantity) },
          },
          data: { stock: { increment: line.quantity } },
        });
        if (count === 0) {
          throw insufficientStock(variants.get(line.variantId)!);
        }
        // De a uno y en el orden del pedido: la respuesta va en ese orden (§3.1).
        const movement = await tx.stockMovement.create({
          data: {
            variantId: line.variantId,
            type: dto.type,
            quantity: line.quantity,
            stockAfter: line.stockAfter,
            reason: dto.reason,
            userId: actor.id,
          },
          select: STOCK_MOVEMENT_SELECT,
        });
        views.push(toStockMovementView(movement));
      }
      return views;
    });
  }

  /** GET /stock-movements (§3.2): el más nuevo primero, con lo dado de baja (§8 #6). */
  async list(query: ListStockMovementsQuery): Promise<Page<StockMovementView>> {
    const { page, pageSize } = query;
    const where = movementsWhere(query);
    // Sin $transaction, como GET /sales: el total y la página en lecturas separadas no cambian nada.
    const [total, rows] = await Promise.all([
      this.prisma.stockMovement.count({ where }),
      this.prisma.stockMovement.findMany({
        where,
        select: STOCK_MOVEMENT_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { items: rows.map(toStockMovementView), total, page, pageSize };
  }
}

/** Filtros del historial (§3.2, §8 #7). Un id que no existe no es error: trae la página vacía. */
export function movementsWhere(
  query: Pick<
    ListStockMovementsQuery,
    'productId' | 'variantId' | 'type' | 'channel' | 'from' | 'to'
  >,
): Prisma.StockMovementWhereInput {
  const where: Prisma.StockMovementWhereInput = {};
  if (query.productId !== undefined) {
    where.variant = { productId: query.productId };
  }
  if (query.variantId !== undefined) where.variantId = query.variantId;
  if (query.type !== undefined) where.type = query.type;
  // Solo los de una venta de ese canal: ingresos, ajustes y cargas no tienen venta y quedan afuera.
  if (query.channel !== undefined) where.sale = { channel: query.channel };
  if (query.from !== undefined || query.to !== undefined) {
    const createdAt: Prisma.DateTimeFilter = {};
    if (query.from !== undefined) {
      createdAt.gte = new Date(`${query.from}T00:00:00${AR_OFFSET}`);
    }
    if (query.to !== undefined) {
      // Hasta el final de ese día inclusive: menor que el comienzo del siguiente.
      const to = new Date(`${query.to}T00:00:00${AR_OFFSET}`);
      createdAt.lt = new Date(to.getTime() + DAY_MS);
    }
    where.createdAt = createdAt;
  }
  return where;
}

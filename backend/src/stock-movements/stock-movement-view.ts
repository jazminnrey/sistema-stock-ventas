import type { Prisma, SaleChannel, StockMovementType } from '@prisma/client';

/**
 * Lo que se lee de cada movimiento. Con `select` explícito: de la prenda salen solo id, código y nombre,
 * así costo y % de recargo no llegan ni a la memoria del endpoint (RF-19, CA-12.8).
 */
export const STOCK_MOVEMENT_SELECT = {
  id: true,
  type: true,
  quantity: true,
  stockAfter: true,
  reason: true,
  createdAt: true,
  user: { select: { id: true, name: true } },
  sale: { select: { id: true, channel: true } },
  exchange: { select: { id: true } },
  variant: {
    select: {
      id: true,
      color: true,
      size: { select: { id: true, label: true } },
      product: { select: { id: true, code: true, name: true } },
    },
  },
} satisfies Prisma.StockMovementSelect;

type StockMovementRow = Prisma.StockMovementGetPayload<{
  select: typeof STOCK_MOVEMENT_SELECT;
}>;

/** Una fila del historial (contrato S4 §2, `StockMovement`). */
export interface StockMovementView {
  id: number;
  type: StockMovementType;
  quantity: number;
  stockAfter: number;
  reason: string | null;
  user: { id: number; name: string };
  product: { id: number; code: string; name: string };
  variant: { id: number; size: { id: number; label: string }; color: string };
  sale: { id: number; channel: SaleChannel } | null;
  /** Solo en EXCHANGE_RETURN y EXCHANGE_DELIVERY (contrato S5 §3.7). */
  exchange: { id: number } | null;
  createdAt: string;
}

export function toStockMovementView(row: StockMovementRow): StockMovementView {
  const { variant } = row;
  return {
    id: row.id,
    type: row.type,
    quantity: row.quantity,
    stockAfter: row.stockAfter,
    reason: row.reason,
    user: { id: row.user.id, name: row.user.name },
    product: {
      id: variant.product.id,
      code: variant.product.code,
      name: variant.product.name,
    },
    variant: {
      id: variant.id,
      size: { id: variant.size.id, label: variant.size.label },
      color: variant.color,
    },
    sale: row.sale ? { id: row.sale.id, channel: row.sale.channel } : null,
    exchange: row.exchange ? { id: row.exchange.id } : null,
    createdAt: row.createdAt.toISOString(),
  };
}

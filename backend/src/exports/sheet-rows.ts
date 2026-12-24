import { PaymentMethod, Prisma, SaleChannel, SaleStatus } from '@prisma/client';
import type { Row } from 'write-excel-file/node';
import { argentinaWallClock } from '../common/date-range.js';
import { formatPesos } from '../common/money.js';
import { sum } from '../sales/pricing.js';

/**
 * Filas de las dos planillas (contrato S4 §3.6, en Excel por decisión de jazmin en HU-13): encabezado en
 * negrita, montos y cantidades como número, fechas como fecha de Excel en hora de Argentina y lo demás como
 * texto. Llevan costo y % de recargo: exportar es solo de la jefa (RF-19, RF-41).
 */

const MONEY_FORMAT = '#,##0.00';
const DATE_FORMAT = 'dd/mm/yyyy hh:mm';

const METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: 'Efectivo',
  DEBIT: 'Débito',
  CREDIT: 'Crédito',
  TRANSFER: 'Transferencia',
  QR: 'QR',
  VOUCHER: 'Vale', // sin usar (S3 §8 #2)
  PAYROLL: 'Descontado del sueldo',
};

const header = (titles: string[]): Row =>
  titles.map((value) => ({ value, fontWeight: 'bold' as const }));

const money = (value: Prisma.Decimal | null) =>
  value === null
    ? null
    : { value: value.toNumber(), type: Number, format: MONEY_FORMAT };

const dateTime = (value: Date) => ({
  value: argentinaWallClock(value),
  type: Date,
  format: DATE_FORMAT,
});

const yesNo = (value: boolean) => (value ? 'Sí' : 'No');

// ---------------------------------------------------------------------------------------------------------
// Prendas y stock

export const PRODUCT_HEADERS = [
  'Código',
  'Prenda',
  'Categoría',
  'Talle',
  'Color',
  'Stock',
  'Costo',
  'Precio efectivo',
  'Precio tarjeta',
  'Precio promo',
  '% recargo',
  'Prenda activa',
  'Talle activo',
];

export interface ExportProduct {
  code: string;
  name: string;
  active: boolean;
  cost: Prisma.Decimal | null;
  cashPrice: Prisma.Decimal;
  /** `null` en las prendas "solo contado": la celda queda vacía (contrato S4 §3.10.4). */
  cardPrice: Prisma.Decimal | null;
  promoPrice: Prisma.Decimal | null;
  cardSurchargePct: Prisma.Decimal | null;
  category: { name: string };
  /** Ya ordenadas por talle y color. */
  variants: {
    color: string;
    stock: number;
    active: boolean;
    size: { label: string };
  }[];
}

/**
 * Una fila por variante, con las dadas de baja marcadas, y una fila sin talle para cada prenda sin
 * variantes (§3.6). Las prendas llegan ordenadas por código (decisión de jazmin, HU-13).
 */
export function productRows(products: ExportProduct[]): Row[] {
  const rows: Row[] = [header(PRODUCT_HEADERS)];
  for (const p of products) {
    const common = (
      size: string | null,
      color: string | null,
      stock: number,
      variantActive: string | null,
    ): Row => [
      p.code,
      p.name,
      p.category.name,
      size,
      color,
      { value: stock, type: Number },
      money(p.cost),
      money(p.cashPrice),
      money(p.cardPrice),
      money(p.promoPrice),
      p.cardSurchargePct === null
        ? null
        : {
            value: p.cardSurchargePct.toNumber(),
            type: Number,
            format: '0.00',
          },
      yesNo(p.active),
      variantActive,
    ];
    if (p.variants.length === 0) {
      // Sin talles: sin talle, sin color, stock 0 y "Talle activo" vacío.
      rows.push(common(null, null, 0, null));
      continue;
    }
    for (const v of p.variants) {
      rows.push(
        common(
          v.size.label,
          v.color === '' ? null : v.color,
          v.stock,
          yesNo(v.active),
        ),
      );
    }
  }
  return rows;
}

// ---------------------------------------------------------------------------------------------------------
// Ventas

export const SALE_HEADERS = [
  'Venta N°',
  'Fecha',
  'Vendedora',
  'Dónde',
  'Estado',
  'Código',
  'Prenda',
  'Talle',
  'Color',
  'Cantidad',
  'Precio',
  'Total línea',
  'Total venta',
  'Pagos',
  'Nota',
  'Motivo de anulación',
];

export interface ExportSale {
  id: number;
  createdAt: Date;
  channel: SaleChannel;
  status: SaleStatus;
  total: Prisma.Decimal;
  notes: string | null;
  voidReason: string | null;
  seller: { name: string };
  /** Ya ordenadas. */
  items: {
    quantity: number;
    unitPrice: Prisma.Decimal;
    lineTotal: Prisma.Decimal;
    variant: {
      color: string;
      size: { label: string };
      product: { code: string; name: string };
    };
  }[];
  payments: {
    method: PaymentMethod;
    amount: Prisma.Decimal;
    installments: number | null;
  }[];
}

/**
 * "Efectivo $ 5.000 + Crédito 3 cuotas $ 8.500" (§3.6). Con 1 cuota, "Crédito 1 cuota"; centavos solo si
 * los tiene (decisión de jazmin, HU-13).
 */
export function paymentsText(
  payments: ExportSale['payments'],
  total?: Prisma.Decimal,
): string {
  const covered = total?.sub(sum(payments.map((p) => p.amount)));
  return [
    ...payments.map((p) => {
      const installments =
        p.installments === null
          ? ''
          : ` ${p.installments} ${p.installments === 1 ? 'cuota' : 'cuotas'}`;
      return `${METHOD_LABEL[p.method]}${installments} ${formatPesos(p.amount)}`;
    }),
    // Lo que falta para el total lo cubrió un saldo a favor (contrato S5 §7).
    ...(covered?.greaterThan(0)
      ? [`Saldo a favor ${formatPesos(covered)}`]
      : []),
  ].join(' + ');
}

/** Una fila por línea de venta, de la más vieja a la más nueva, con las anuladas marcadas (§3.6). */
export function saleRows(sales: ExportSale[]): Row[] {
  const rows: Row[] = [header(SALE_HEADERS)];
  for (const s of sales) {
    const payments = paymentsText(s.payments, s.total);
    for (const item of s.items) {
      rows.push([
        { value: s.id, type: Number },
        dateTime(s.createdAt),
        s.seller.name,
        s.channel === SaleChannel.CORDOBA ? 'Córdoba' : 'Local',
        s.status === SaleStatus.VOIDED ? 'Anulada' : 'Completada',
        item.variant.product.code,
        item.variant.product.name,
        item.variant.size.label,
        item.variant.color === '' ? null : item.variant.color,
        { value: item.quantity, type: Number },
        money(item.unitPrice),
        money(item.lineTotal),
        money(s.total),
        payments,
        s.notes,
        s.voidReason,
      ]);
    }
  }
  return rows;
}

import { Prisma, SaleChannel, SaleStatus } from '@prisma/client';
import {
  type ExportProduct,
  type ExportSale,
  paymentsText,
  PRODUCT_HEADERS,
  productRows,
  SALE_HEADERS,
  saleRows,
} from './sheet-rows.js';

const d = (v: number | string) => new Prisma.Decimal(v);

/** El valor de una celda, sea objeto o valor suelto. */
const value = (cell: unknown) =>
  cell !== null && typeof cell === 'object' && 'value' in cell
    ? (cell as { value: unknown }).value
    : cell;
const values = (row: unknown[]) => row.map(value);

// Datos ficticios.
const remera: ExportProduct = {
  code: 'RB-01',
  name: 'Remera básica',
  active: true,
  cost: d(5000),
  cashPrice: d(10000),
  cardPrice: d(13500),
  promoPrice: null,
  cardSurchargePct: d(35),
  category: { name: 'Remeras' },
  variants: [
    { color: 'Negro', stock: 2, active: true, size: { label: 'M' } },
    { color: '', stock: 0, active: false, size: { label: 'L' } },
  ],
};

describe('productRows', () => {
  it('encabezado en negrita y una fila por variante, con costo y recargo', () => {
    const rows = productRows([remera]);
    expect(values(rows[0])).toEqual(PRODUCT_HEADERS);
    expect(rows[0][0]).toMatchObject({ fontWeight: 'bold' });
    expect(values(rows[1])).toEqual([
      'RB-01',
      'Remera básica',
      'Remeras',
      'M',
      'Negro',
      2,
      5000,
      10000,
      13500,
      null,
      35,
      'Sí',
      'Sí',
    ]);
    // Sin color: celda vacía. Talle dado de baja: "No".
    expect(values(rows[2]).slice(3, 5)).toEqual(['L', null]);
    expect(values(rows[2])[12]).toBe('No');
  });

  it('los montos son números con 2 decimales, no texto', () => {
    const [, row] = productRows([remera]);
    expect(row[7]).toEqual({ value: 10000, type: Number, format: '#,##0.00' });
  });

  it('prenda sin talles: una fila sin talle, sin color, stock 0 y "Talle activo" vacío', () => {
    const rows = productRows([
      { ...remera, active: false, cost: null, variants: [] },
    ]);
    expect(rows).toHaveLength(2);
    expect(values(rows[1])).toEqual([
      'RB-01',
      'Remera básica',
      'Remeras',
      null,
      null,
      0,
      null,
      10000,
      13500,
      null,
      35,
      'No',
      null,
    ]);
  });

  it('prenda "solo contado": precio tarjeta y % vacíos (contrato S4 §3.10.4)', () => {
    const [, row] = productRows([
      {
        ...remera,
        cashPrice: d(3500),
        cardPrice: null,
        cardSurchargePct: null,
        promoPrice: d(3500),
      },
    ]);
    expect(values(row).slice(7, 11)).toEqual([3500, null, 3500, null]);
  });
});

const venta: ExportSale = {
  id: 41,
  createdAt: new Date('2026-12-18T23:55:00Z'),
  channel: SaleChannel.CORDOBA,
  status: SaleStatus.VOIDED,
  total: d(13500),
  notes: 'Envío por correo',
  voidReason: 'Cambio de talle',
  seller: { name: 'Zoe' },
  items: [
    {
      quantity: 1,
      unitPrice: d(13500),
      lineTotal: d(13500),
      variant: {
        color: 'Negro',
        size: { label: 'M' },
        product: { code: 'RB-01', name: 'Remera básica' },
      },
    },
  ],
  payments: [
    { method: 'CASH', amount: d(5000), installments: null },
    { method: 'CREDIT', amount: d('8500'), installments: 3 },
  ],
};

describe('paymentsText', () => {
  it('el ejemplo del contrato', () => {
    expect(paymentsText(venta.payments)).toBe(
      'Efectivo $ 5.000 + Crédito 3 cuotas $ 8.500',
    );
  });

  it('lo que cubrió un saldo a favor va al final (S5 §7)', () => {
    expect(paymentsText(venta.payments.slice(0, 1), d(13500))).toBe(
      'Efectivo $ 5.000 + Saldo a favor $ 8.500',
    );
    expect(paymentsText([], d(500))).toBe('Saldo a favor $ 500');
  });

  it('1 cuota en singular y centavos solo si los tiene', () => {
    expect(
      paymentsText([
        { method: 'CREDIT', amount: d('12000.50'), installments: 1 },
      ]),
    ).toBe('Crédito 1 cuota $ 12.000,50');
  });
});

describe('saleRows', () => {
  it('una fila por línea, con la venta, la fecha en hora de Argentina y la anulación', () => {
    const rows = saleRows([venta]);
    expect(values(rows[0])).toEqual(SALE_HEADERS);
    expect(values(rows[1])).toEqual([
      41,
      new Date('2026-12-18T20:55:00Z'), // 20:55 en Argentina, escrita como hora de reloj
      'Zoe',
      'Córdoba',
      'Anulada',
      'RB-01',
      'Remera básica',
      'M',
      'Negro',
      1,
      13500,
      13500,
      13500,
      'Efectivo $ 5.000 + Crédito 3 cuotas $ 8.500',
      'Envío por correo',
      'Cambio de talle',
    ]);
    expect(rows[1][1]).toMatchObject({ format: 'dd/mm/yyyy hh:mm' });
  });

  it('local y completada, sin nota ni motivo', () => {
    const [, row] = saleRows([
      {
        ...venta,
        channel: SaleChannel.STORE,
        status: SaleStatus.COMPLETED,
        notes: null,
        voidReason: null,
      },
    ]);
    expect(values(row).slice(3, 5)).toEqual(['Local', 'Completada']);
    expect(values(row).slice(14)).toEqual([null, null]);
  });
});

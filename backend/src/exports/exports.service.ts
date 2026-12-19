import { Injectable } from '@nestjs/common';
import writeXlsxFile, { type Row } from 'write-excel-file/node';
import { validationError } from '../common/api-exception.js';
import { dayRange, todayInArgentina } from '../common/date-range.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ExportSalesQuery } from './dto/export-sales.query.js';
import { productRows, saleRows } from './sheet-rows.js';

/** Un archivo listo para bajar. */
export interface ExportFile {
  filename: string;
  content: Buffer;
}

/** Exportar a Excel (RF-41, RNF-10; contrato S4 §3.6). Solo la jefa: el controller lleva el @Roles. */
@Injectable()
export class ExportsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Prendas y stock: todas, también las dadas de baja (marcadas), por código. */
  async products(): Promise<ExportFile> {
    const products = await this.prisma.product.findMany({
      orderBy: { code: 'asc' },
      select: {
        code: true,
        name: true,
        active: true,
        cost: true,
        cashPrice: true,
        cardPrice: true,
        promoPrice: true,
        cardSurchargePct: true,
        category: { select: { name: true } },
        variants: {
          // Talle en el orden de los talles (S antes que M, 38 antes que 40) y después color.
          orderBy: [{ size: { sortOrder: 'asc' } }, { color: 'asc' }],
          select: {
            color: true,
            stock: true,
            active: true,
            size: { select: { label: true } },
          },
        },
      },
    });
    return {
      filename: `prendas-y-stock-${todayInArgentina()}.xlsx`,
      content: await toXlsx(productRows(products), 'Prendas y stock'),
    };
  }

  /** Ventas de un rango (hasta 366 días), con las anuladas marcadas, de la más vieja a la más nueva. */
  async sales(query: ExportSalesQuery): Promise<ExportFile> {
    const { from, to } = query;
    if (from === undefined || to === undefined) {
      throw validationError(['Elegí las fechas desde y hasta']);
    }
    const sales = await this.prisma.sale.findMany({
      where: { createdAt: dayRange(from, to) },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        createdAt: true,
        channel: true,
        status: true,
        total: true,
        notes: true,
        voidReason: true,
        seller: { select: { name: true } },
        items: {
          orderBy: { id: 'asc' },
          select: {
            quantity: true,
            unitPrice: true,
            lineTotal: true,
            variant: {
              select: {
                color: true,
                size: { select: { label: true } },
                product: { select: { code: true, name: true } },
              },
            },
          },
        },
        payments: {
          orderBy: { id: 'asc' },
          select: { method: true, amount: true, installments: true },
        },
      },
    });
    return {
      filename: `ventas-${from}-al-${to}.xlsx`,
      content: await toXlsx(saleRows(sales), 'Ventas'),
    };
  }
}

/** Una hoja con su nombre; el encabezado queda fijo arriba al bajar. */
async function toXlsx(rows: Row[], sheet: string): Promise<Buffer> {
  return writeXlsxFile(rows, { sheet, stickyRowsCount: 1 }).toBuffer();
}

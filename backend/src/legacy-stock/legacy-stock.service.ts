import { Injectable } from '@nestjs/common';
import { LegacySeason, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Page } from '../products/products.service.js';
import { ListLegacyStockQuery } from './dto/list-legacy-stock.query.js';

/** Una fila de la planilla vieja (contrato S4 §3.9). `null` = la planilla no lo dice. */
export interface LegacyStockView {
  id: number;
  season: LegacySeason;
  article: string;
  received: number | null;
  sold: number | null;
  price: number | null;
  remaining: number | null;
}

@Injectable()
export class LegacyStockService {
  constructor(private readonly prisma: PrismaService) {}

  /** En el orden de la planilla: primero la hoja 2023-2026, después verano 2022/2023. */
  async list(query: ListLegacyStockQuery): Promise<Page<LegacyStockView>> {
    const { q, season, page, pageSize } = query;
    const filters = [Prisma.sql`TRUE`];
    if (season !== undefined) {
      filters.push(Prisma.sql`season = ${season}::"LegacySeason"`);
    }
    if (q !== undefined) {
      // Va en SQL porque Prisma no sabe comparar sin espacios ("CB1 -7"). strpos no tiene comodines.
      filters.push(
        Prisma.sql`strpos(upper(regexp_replace(article, '\\s', '', 'g')), upper(${q})) > 0`,
      );
    }
    const where = Prisma.join(filters, ' AND ');
    const [[{ total }], rows] = await Promise.all([
      this.prisma.$queryRaw<[{ total: number }]>`
        SELECT count(*)::int AS total FROM legacy_stock WHERE ${where}`,
      this.prisma.$queryRaw<
        (Omit<LegacyStockView, 'price'> & { price: Prisma.Decimal | null })[]
      >`
        SELECT id, season::text AS season, article, received, sold, price, remaining
        FROM legacy_stock WHERE ${where}
        ORDER BY legacy_stock.season, sheet_row
        LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
    ]);
    return {
      items: rows.map((row) => ({
        ...row,
        price: row.price === null ? null : row.price.toNumber(),
      })),
      total,
      page,
      pageSize,
    };
  }
}

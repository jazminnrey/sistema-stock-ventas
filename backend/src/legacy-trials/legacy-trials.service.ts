import { Injectable } from '@nestjs/common';
import { LegacyTrialStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Page } from '../products/products.service.js';
import type {
  LegacyTrialOrigin,
  ListLegacyTrialsQuery,
} from './dto/list-legacy-trials.query.js';

export interface LegacyTrialView {
  id: number;
  /** aaaa-mm-dd */
  date: string | null;
  seller: string;
  code: string;
  description: string;
  quantity: string;
  price: number | null;
  customer: string;
  observation: string;
  status: LegacyTrialStatus;
}

@Injectable()
export class LegacyTrialsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Lista vieja de Córdoba, la más nueva primero, y cuántas hay de cada estado con la misma búsqueda. */
  async list({
    q,
    status,
    origin,
    page,
    pageSize,
  }: ListLegacyTrialsQuery): Promise<
    Page<LegacyTrialView> & { counts: Record<LegacyTrialStatus, number> }
  > {
    const contains = { contains: q, mode: 'insensitive' as const };
    const search: Prisma.LegacyTrialWhereInput = {
      ...(await this.byOrigin(origin)),
      ...(q && {
        OR: [
          { customer: contains },
          { description: contains },
          { code: contains },
          { observation: contains },
        ],
      }),
    };
    const where = { ...search, status };
    const [total, rows, groups] = await Promise.all([
      this.prisma.legacyTrial.count({ where }),
      this.prisma.legacyTrial.findMany({
        where,
        orderBy: { sheetRow: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.legacyTrial.groupBy({
        by: ['status'],
        where: search,
        _count: true,
      }),
    ]);
    const counts = Object.fromEntries(
      Object.values(LegacyTrialStatus).map((s) => [
        s,
        groups.find((g) => g.status === s)?._count ?? 0,
      ]),
    ) as Record<LegacyTrialStatus, number>;
    return {
      items: rows.map(({ sheetRow: _row, date, price, ...r }) => ({
        ...r,
        date: date?.toISOString().slice(0, 10) ?? null,
        price: price?.toNumber() ?? null,
      })),
      total,
      page,
      pageSize,
      counts,
    };
  }

  /** La hoja no distingue: es de una empleada si la clienta es una de las que anotan. */
  private async byOrigin(
    origin?: LegacyTrialOrigin,
  ): Promise<Prisma.LegacyTrialWhereInput> {
    if (!origin) return {};
    const sellers = await this.prisma.legacyTrial.findMany({
      distinct: ['seller'],
      select: { seller: true },
    });
    const employees: Prisma.LegacyTrialWhereInput = {
      customer: {
        in: sellers.map((s) => s.seller).filter(Boolean),
        mode: 'insensitive',
      },
    };
    return origin === 'STORE' ? employees : { NOT: employees };
  }
}

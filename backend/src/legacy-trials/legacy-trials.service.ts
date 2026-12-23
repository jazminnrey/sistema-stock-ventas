import { HttpStatus, Injectable } from '@nestjs/common';
import { LegacyTrialStatus, Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user.js';
import { ApiException } from '../common/api-exception.js';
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
  /** Si lo corrigieron desde la app: qué decía la planilla, quién y cuándo. */
  changed: { from: LegacyTrialStatus; by: string; at: Date } | null;
}

const CHANGED_BY = { changedBy: { select: { name: true } } };

const toView = (
  t: Prisma.LegacyTrialGetPayload<{ include: typeof CHANGED_BY }>,
): LegacyTrialView => ({
  id: t.id,
  date: t.date?.toISOString().slice(0, 10) ?? null,
  seller: t.seller,
  code: t.code,
  description: t.description,
  quantity: t.quantity,
  price: t.price?.toNumber() ?? null,
  customer: t.customer,
  observation: t.observation,
  status: t.status,
  changed:
    t.sheetStatus && t.changedBy && t.changedAt
      ? { from: t.sheetStatus, by: t.changedBy.name, at: t.changedAt }
      : null,
});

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
      // Las que quedaron apartadas en la app se ven ahí, con sus botones.
      reservationId: null,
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
        include: CHANGED_BY,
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
      items: rows.map(toView),
      total,
      page,
      pageSize,
      counts,
    };
  }

  /**
   * Corrige en qué quedó una prenda de la planilla (pedido de jazmin, 23/12/2026), la jefa o una empleada.
   * Solo cambia la lista: lo cobrado ya está en las ventas viejas, así que no mueve stock ni plata.
   */
  async setStatus(
    id: number,
    status: LegacyTrialStatus,
    actor: AuthUser,
  ): Promise<LegacyTrialView> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM legacy_trials WHERE id = ${id} FOR UPDATE`;
      const trial = await tx.legacyTrial.findUnique({
        where: { id },
        include: CHANGED_BY,
      });
      if (!trial)
        throw new ApiException(
          HttpStatus.NOT_FOUND,
          'NOT_FOUND',
          'No encontramos esa prenda',
        );
      if (trial.reservationId)
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'VALIDATION_ERROR',
          'Esa prenda está apartada en la app. Marcala con sus botones.',
        );
      if (trial.status === status) return toView(trial);
      const original = trial.sheetStatus ?? trial.status;
      // Volver a estar a prueba es apartar una prenda del stock: eso se carga como cualquier otra.
      if (status === 'ON_TRIAL' && original !== 'ON_TRIAL')
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'VALIDATION_ERROR',
          'Para que quede a prueba y apartada, cargala en Nueva venta',
        );
      return toView(
        await tx.legacyTrial.update({
          where: { id },
          data: {
            status,
            sheetStatus: original,
            changedAt: new Date(),
            changedById: actor.id,
          },
          include: CHANGED_BY,
        }),
      );
    });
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

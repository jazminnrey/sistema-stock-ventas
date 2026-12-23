import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ApiException, validationError } from '../common/api-exception.js';
import { DATE_MESSAGE, isDay, todayInArgentina } from '../common/date-range.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { fromDateColumn, toDateColumn } from './business-days.js';
import type { CreateClosedDayDto } from './dto/closed-day.dto.js';

export interface ClosedDayView {
  date: string;
  name: string;
}

/** Feriados con el local cerrado (HU-26, contrato S5 §3.1). */
@Injectable()
export class ClosedDaysService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    year = Number(todayInArgentina().slice(0, 4)),
  ): Promise<ClosedDayView[]> {
    const rows = await this.prisma.closedDay.findMany({
      where: {
        date: {
          gte: toDateColumn(`${year}-01-01`),
          lte: toDateColumn(`${year}-12-31`),
        },
      },
      orderBy: { date: 'asc' },
    });
    return rows.map((r) => ({ date: fromDateColumn(r.date), name: r.name }));
  }

  async create(dto: CreateClosedDayDto): Promise<ClosedDayView> {
    try {
      await this.prisma.closedDay.create({
        data: { date: toDateColumn(dto.date), name: dto.name },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'CLOSED_DAY_EXISTS',
          'Ese día ya está cargado',
        );
      }
      throw error;
    }
    return { date: dto.date, name: dto.name };
  }

  /** No es historial: se borra para corregir una fecha mal cargada (§3.1). */
  async remove(date: string): Promise<void> {
    if (!isDay(date)) throw validationError([DATE_MESSAGE]);
    const { count } = await this.prisma.closedDay.deleteMany({
      where: { date: toDateColumn(date) },
    });
    if (count === 0) {
      throw new ApiException(
        HttpStatus.NOT_FOUND,
        'CLOSED_DAY_NOT_FOUND',
        'Ese día no está cargado',
      );
    }
  }
}

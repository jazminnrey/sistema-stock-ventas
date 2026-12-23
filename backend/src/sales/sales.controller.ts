import type { Response } from 'express';
import {
  Body,
  Res,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser, Roles } from '../common/decorators.js';
import { ParseIdPipe } from '../common/validation.js';
import { CreateSaleDto } from './dto/create-sale.dto.js';
import { DailySalesQuery } from './dto/daily-sales.query.js';
import { DaySummaryQuery } from './dto/day-summary.query.js';
import { ListSalesQuery } from './dto/list-sales.query.js';
import { MonthlySalesQuery } from './dto/monthly-sales.query.js';
import { PreviewSaleDto } from './dto/preview-sale.dto.js';
import { VoidSaleDto } from './dto/void-sale.dto.js';
import { SalesService } from './sales.service.js';

/**
 * Ventas (contrato S3 §3). Cargar, listar y ver: jefa y empleadas; la empleada ve las ventas de todas
 * (§4, §8 #9). Anular: solo la jefa (RF-25, RNF-07).
 */
@Controller('sales')
export class SalesController {
  constructor(private readonly sales: SalesService) {}

  /** Calcula precios y total sin guardar (§3.1). 200, no 201: no crea nada. */
  @Post('preview')
  @HttpCode(HttpStatus.OK)
  preview(@Body() dto: PreviewSaleDto) {
    return this.sales.preview(dto);
  }

  @Post()
  create(@Body() dto: CreateSaleDto, @CurrentUser() user: AuthUser) {
    return this.sales.create(dto, user);
  }

  /** 200, no 201: cambia una venta que ya existe (§3.5). */
  @Post(':id/void')
  @Roles(UserRole.OWNER)
  @HttpCode(HttpStatus.OK)
  async voidSale(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: VoidSaleDto,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.sales.voidSale(id, dto, user);
    if ('review' in result) res.status(202);
    return result;
  }

  @Get()
  list(@Query() query: ListSalesQuery) {
    return this.sales.list(query);
  }

  /** Resumen del día (S4 §3.4), para las dos. Va antes de `:id` para que "summary" no se lea como id. */
  @Get('summary')
  summary(@Query() query: DaySummaryQuery) {
    return this.sales.summary(query);
  }

  /** Ventas por mes (S4 §3.5), solo la jefa (RF-40, tabla 4.9). También antes de `:id`. */
  @Get('monthly')
  @Roles(UserRole.OWNER)
  monthly(@Query() query: MonthlySalesQuery) {
    return this.sales.monthly(query);
  }

  /** Lo cobrado cada día de un mes (HU-31), solo la jefa, como las ventas por mes. */
  @Get('daily')
  @Roles(UserRole.OWNER)
  daily(@Query() query: DailySalesQuery) {
    return this.sales.daily(query);
  }

  /** Ventas y cobros anteriores a la app (HU-31), para las dos, con los filtros de la lista. */
  @Get('legacy')
  legacy(@Query() query: ListSalesQuery) {
    return this.sales.legacy(query);
  }

  @Get(':id')
  get(@Param('id', ParseIdPipe) id: number) {
    return this.sales.get(id);
  }
}

import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser, Roles } from '../common/decorators.js';
import { CreateStockMovementDto } from './dto/create-stock-movement.dto.js';
import { ListStockMovementsQuery } from './dto/list-stock-movements.query.js';
import { StockMovementsService } from './stock-movements.service.js';

/**
 * Movimientos de stock (contrato S4 §3.1 y §3.2). Cargar ingresos, ajustes y retiros: solo la jefa (tabla 4.9,
 * RNF-07). Ver el historial: jefa y empleadas (RF-14).
 */
@Controller('stock-movements')
export class StockMovementsController {
  constructor(private readonly movements: StockMovementsService) {}

  @Post()
  @Roles(UserRole.OWNER)
  create(@Body() dto: CreateStockMovementDto, @CurrentUser() user: AuthUser) {
    return this.movements.create(dto, user);
  }

  @Get()
  list(@Query() query: ListStockMovementsQuery) {
    return this.movements.list(query);
  }
}

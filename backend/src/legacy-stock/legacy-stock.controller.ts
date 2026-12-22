import { Controller, Get, Query } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Roles } from '../common/decorators.js';
import { ListLegacyStockQuery } from './dto/list-legacy-stock.query.js';
import { LegacyStockService } from './legacy-stock.service.js';

/** Planilla vieja "ROPA STOCK" (contrato S4 §3.9). Solo la jefa y solo lectura (RF-16). */
@Controller('legacy-stock')
export class LegacyStockController {
  constructor(private readonly legacyStock: LegacyStockService) {}

  @Get()
  @Roles(UserRole.OWNER)
  list(@Query() query: ListLegacyStockQuery) {
    return this.legacyStock.list(query);
  }
}

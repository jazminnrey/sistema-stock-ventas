import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser } from '../common/decorators.js';
import { ParseIdPipe } from '../common/validation.js';
import { CreateSaleDto } from './dto/create-sale.dto.js';
import { ListSalesQuery } from './dto/list-sales.query.js';
import { PreviewSaleDto } from './dto/preview-sale.dto.js';
import { SalesService } from './sales.service.js';

/**
 * Ventas (contrato S3 §3). Cargar, listar y ver: jefa y empleadas; la empleada ve las ventas de todas
 * (§4, §8 #9).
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

  @Get()
  list(@Query() query: ListSalesQuery) {
    return this.sales.list(query);
  }

  @Get(':id')
  get(@Param('id', ParseIdPipe) id: number) {
    return this.sales.get(id);
  }
}

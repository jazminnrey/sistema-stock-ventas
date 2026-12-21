import { Body, Controller, Get, Post } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Roles } from '../common/decorators.js';
import { CreateSupplierDto } from './dto/create-supplier.dto.js';
import { SuppliersService } from './suppliers.service.js';

/**
 * Proveedores (contrato S4 §3.10.1): listar, todas (para el filtro de Stock); crear, solo la jefa
 * (§4). Editar y dar de baja no están en esta historia (§8 #26).
 */
@Controller('suppliers')
export class SuppliersController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Get()
  list() {
    return this.suppliers.list();
  }

  @Post()
  @Roles(UserRole.OWNER)
  create(@Body() dto: CreateSupplierDto) {
    return this.suppliers.create(dto.name);
  }
}

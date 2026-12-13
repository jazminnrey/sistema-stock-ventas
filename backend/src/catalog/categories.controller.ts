import { Body, Controller, Get, Post } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Roles } from '../common/decorators.js';
import { CatalogService } from './catalog.service.js';
import { CreateCategoryDto } from './dto/create-category.dto.js';

/** Categorías (contrato S2 §3.2): listar todas; crear, solo la jefa. */
@Controller('categories')
export class CategoriesController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  list() {
    return this.catalog.listCategories();
  }

  @Post()
  @Roles(UserRole.OWNER)
  create(@Body() dto: CreateCategoryDto) {
    return this.catalog.createCategory(dto.name);
  }
}

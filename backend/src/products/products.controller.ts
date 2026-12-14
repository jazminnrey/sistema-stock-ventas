import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser, Roles } from '../common/decorators.js';
import { ParseIdPipe } from '../common/validation.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { ListProductsQuery } from './dto/list-products.query.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import { VariantInputDto } from './dto/variant-input.dto.js';
import { ProductsService } from './products.service.js';
import { VariantsService } from './variants.service.js';

/**
 * Prendas y sus variantes (contrato S2 §3.3 y §3.4). Ver una prenda: todas (sin costo ni % para la
 * empleada). Todo lo demás: solo la jefa (tabla 4.9, §4).
 */
@Controller('products')
export class ProductsController {
  constructor(
    private readonly products: ProductsService,
    private readonly variants: VariantsService,
  ) {}

  /**
   * Colores cargados, para el filtro del listado de stock (HU-05). Va antes de `:id` para que
   * "colors" no se tome como un id.
   */
  @Get('colors')
  colors() {
    return this.products.colors();
  }

  @Get(':id')
  findOne(@Param('id', ParseIdPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.products.findOne(id, user.role);
  }

  /** Listado de stock (§3.3.1): todas; a la empleada, sin costo ni % y sin lo dado de baja. */
  @Get()
  list(@Query() query: ListProductsQuery, @CurrentUser() user: AuthUser) {
    return this.products.list(query, user.role);
  }

  /** Historial de precios (§3.5): solo la jefa. */
  @Get(':id/price-history')
  @Roles(UserRole.OWNER)
  priceHistory(@Param('id', ParseIdPipe) id: number) {
    return this.products.priceHistory(id);
  }

  @Post()
  @Roles(UserRole.OWNER)
  create(@Body() dto: CreateProductDto, @CurrentUser() user: AuthUser) {
    return this.products.create(dto, user);
  }

  @Patch(':id')
  @Roles(UserRole.OWNER)
  update(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: UpdateProductDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.products.update(id, dto, user);
  }

  @Delete(':id')
  @Roles(UserRole.OWNER)
  @HttpCode(204)
  deactivate(@Param('id', ParseIdPipe) id: number) {
    return this.products.deactivate(id);
  }

  @Post(':id/reactivate')
  @Roles(UserRole.OWNER)
  @HttpCode(200)
  reactivate(@Param('id', ParseIdPipe) id: number) {
    return this.products.reactivate(id);
  }

  @Post(':id/variants')
  @Roles(UserRole.OWNER)
  addVariant(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: VariantInputDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.variants.add(id, dto, user);
  }

  @Delete(':id/variants/:variantId')
  @Roles(UserRole.OWNER)
  @HttpCode(204)
  deactivateVariant(
    @Param('id', ParseIdPipe) id: number,
    @Param('variantId', ParseIdPipe) variantId: number,
  ) {
    return this.variants.deactivate(id, variantId);
  }
}

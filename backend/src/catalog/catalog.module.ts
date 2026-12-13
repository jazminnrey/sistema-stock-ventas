import { Module } from '@nestjs/common';
import { CatalogService } from './catalog.service.js';
import { CategoriesController } from './categories.controller.js';
import { SizesController } from './sizes.controller.js';

@Module({
  controllers: [SizesController, CategoriesController],
  providers: [CatalogService],
})
export class CatalogModule {}

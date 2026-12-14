import { Module } from '@nestjs/common';
import { ProductsController } from './products.controller.js';
import { ProductsService } from './products.service.js';
import { VariantsService } from './variants.service.js';

@Module({
  controllers: [ProductsController],
  providers: [ProductsService, VariantsService],
})
export class ProductsModule {}

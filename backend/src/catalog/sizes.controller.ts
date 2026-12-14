import { Controller, Get } from '@nestjs/common';
import { CatalogService } from './catalog.service.js';

/** GET /sizes: todas las usuarias (contrato S2 §3.1). */
@Controller('sizes')
export class SizesController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  list() {
    return this.catalog.listSizes();
  }
}

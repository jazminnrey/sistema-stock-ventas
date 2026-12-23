import { Controller, Get, Query } from '@nestjs/common';
import { ListLegacyTrialsQuery } from './dto/list-legacy-trials.query.js';
import { LegacyTrialsService } from './legacy-trials.service.js';

/** Hoja CORDOBA anterior a la app (HU-31). Solo lectura, para las dos. */
@Controller('legacy-trials')
export class LegacyTrialsController {
  constructor(private readonly trials: LegacyTrialsService) {}

  @Get()
  list(@Query() query: ListLegacyTrialsQuery) {
    return this.trials.list(query);
  }
}

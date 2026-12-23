import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser } from '../common/decorators.js';
import { ParseIdPipe } from '../common/validation.js';
import { ChangeLegacyTrialDto } from './dto/change-legacy-trial.dto.js';
import { ListLegacyTrialsQuery } from './dto/list-legacy-trials.query.js';
import { LegacyTrialsService } from './legacy-trials.service.js';

/** Hoja CORDOBA anterior a la app (HU-31). Para las dos. */
@Controller('legacy-trials')
export class LegacyTrialsController {
  constructor(private readonly trials: LegacyTrialsService) {}

  @Get()
  list(@Query() query: ListLegacyTrialsQuery) {
    return this.trials.list(query);
  }

  @Patch(':id')
  change(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: ChangeLegacyTrialDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.trials.setStatus(id, dto.status, user);
  }
}

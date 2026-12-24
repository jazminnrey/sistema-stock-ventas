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
import { UserRole } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser, Roles } from '../common/decorators.js';
import { ParseIdPipe } from '../common/validation.js';
import {
  CreateExchangeDto,
  ExchangeInputDto,
} from './dto/exchange-input.dto.js';
import {
  CandidatesQuery,
  ListExchangesQuery,
  ListStoreCreditsQuery,
} from './dto/list-exchanges.query.js';
import { ExchangesService } from './exchanges.service.js';

/** Cambios y devoluciones (contrato S5 §3.2 a §3.5): todas; la lista, solo la jefa. */
@Controller('exchanges')
export class ExchangesController {
  constructor(private readonly exchanges: ExchangesService) {}

  /** Va antes de `:id` para que "candidates" no se lea como id. */
  @Get('candidates')
  candidates(@Query() query: CandidatesQuery) {
    return this.exchanges.candidates(query);
  }

  /** 200, no 201: no crea nada. */
  @Post('preview')
  @HttpCode(HttpStatus.OK)
  preview(@Body() dto: ExchangeInputDto) {
    return this.exchanges.preview(dto);
  }

  @Post()
  create(@Body() dto: CreateExchangeDto, @CurrentUser() user: AuthUser) {
    return this.exchanges.create(dto, user);
  }

  @Get()
  @Roles(UserRole.OWNER)
  list(@Query() query: ListExchangesQuery) {
    return this.exchanges.list(query);
  }

  @Get(':id')
  get(@Param('id', ParseIdPipe) id: number) {
    return this.exchanges.get(id);
  }
}

/** Saldos a favor (contrato S5 §3.6): todas; el teléfono, solo la jefa. */
@Controller('store-credits')
export class StoreCreditsController {
  constructor(private readonly exchanges: ExchangesService) {}

  @Get()
  list(@Query() query: ListStoreCreditsQuery, @CurrentUser() user: AuthUser) {
    return this.exchanges.storeCredits(query, user);
  }

  @Get(':id')
  get(@Param('id', ParseIdPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.exchanges.storeCredit(id, user);
  }
}

import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Roles } from '../common/decorators.js';
import { ClosedDaysService } from './closed-days.service.js';
import {
  CreateClosedDayDto,
  ListClosedDaysQuery,
} from './dto/closed-day.dto.js';

/** Feriados con el local cerrado (contrato S5 §3.1): solo la jefa. */
@Controller('closed-days')
@Roles(UserRole.OWNER)
export class ClosedDaysController {
  constructor(private readonly closedDays: ClosedDaysService) {}

  @Get()
  list(@Query() query: ListClosedDaysQuery) {
    return this.closedDays.list(query.year);
  }

  @Post()
  create(@Body() dto: CreateClosedDayDto) {
    return this.closedDays.create(dto);
  }

  @Delete(':date')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('date') date: string) {
    return this.closedDays.remove(date);
  }
}

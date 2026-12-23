import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser, Roles } from '../common/decorators.js';
import { ParseIdPipe } from '../common/validation.js';
import { CashService } from './cash.service.js';
import { conflict } from './reserve.service.js';
import {
  RequestDto,
  CountDto,
  ApprovalDto,
  JustifyDto,
  OpenDto,
  TransferDto,
  OutflowDto,
  ReserveDto,
} from './cash.dto.js';

@Controller('cash')
export class CashController {
  constructor(private readonly cash: CashService) {}
  @Get('status') status(@CurrentUser() user: AuthUser) {
    return this.cash.status(user);
  }
  @Get('history') history(
    @CurrentUser() user: AuthUser,
    @Query('date') date?: string,
  ) {
    return this.cash.history(user, typeof date === 'string' ? date : undefined);
  }
  @Roles('OWNER') @Get('alerts') alerts() {
    return this.cash.alerts();
  }
  @Roles('OWNER') @Post('reserve') reserve(
    @CurrentUser() user: AuthUser,
    @Body() dto: ReserveDto,
  ) {
    return this.cash.write(user, 'reserve', dto, async (tx) => {
      if (await tx.cashReserve.count()) conflict('RESERVE_ALREADY_INITIALIZED');
      const r = await tx.cashReserve.create({
        data: { amount: dto.amount, initializedById: user.id },
      });
      return { amount: dto.amount, initializedAt: r.initializedAt };
    });
  }
  @Post('sessions') open(@CurrentUser() user: AuthUser, @Body() dto: OpenDto) {
    return this.cash.open(user, dto);
  }
  @Post('outflows') out(
    @CurrentUser() user: AuthUser,
    @Body() dto: OutflowDto,
  ) {
    return this.cash.move(user, dto);
  }
  @Post('transfers') transfer(
    @CurrentUser() user: AuthUser,
    @Body() dto: TransferDto,
  ) {
    return this.cash.move(user, dto);
  }
  @Post('sessions/:id/close') @HttpCode(200) async close(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: CountDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.cash.close(user, id, dto);
    if (result.status === 'NEEDS_REASON') res.status(202);
    return result;
  }
  @Post('sessions/:id/justify') @HttpCode(200) justify(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: JustifyDto,
  ) {
    return this.cash.close(user, id, dto);
  }
  @Roles('OWNER') @Post('sessions/:id/approve') @HttpCode(200) approve(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: ApprovalDto,
  ) {
    return this.cash.close(user, id, dto);
  }
  @Roles('OWNER') @Post('alerts/:id/acknowledge') @HttpCode(200) ack(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: RequestDto,
  ) {
    return this.cash.acknowledge(user, id, dto);
  }
}

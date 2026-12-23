import {
  Get,
  Post,
  Patch,
  Controller,
  Body,
  Module,
  Query,
  Param,
  HttpCode,
} from '@nestjs/common';
import { CurrentUser } from '../common/decorators.js';
import { ParseIdPipe } from '../common/validation.js';
import type { AuthUser } from '../auth/auth-user.js';
import {
  PreviewDto,
  CustomerDto,
  CancelDto,
  PaymentDto,
  BookingDto,
  UpdateCustomerDto,
} from './reservations.dto.js';
import { RequestDto } from '../cash/cash.dto.js';
import {
  ReservationsService,
  reservationsEnabled,
} from './reservations.service.js';
@Controller('reservations')
class ReservationsController {
  constructor(private readonly service: ReservationsService) {}
  @Get('status') status() {
    return { enabled: reservationsEnabled() };
  }
  @Get() list() {
    return this.service.list();
  }
  @Get('customers') customers(@Query('q') q?: string) {
    return this.service.customers(typeof q === 'string' ? q : '');
  }
  @Get('debtors') debtors() {
    return this.service.debtors();
  }
  @Get('customers/:id') detail(@Param('id', ParseIdPipe) id: number) {
    return this.service.customerDetail(id);
  }
  @Patch('customers/:id') update(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() d: UpdateCustomerDto,
  ) {
    return this.service.updateCustomer(u, id, d);
  }
  @Post('customers/:id/payments') payDebt(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() d: PaymentDto,
  ) {
    return this.service.payDebt(u, id, d);
  }
  @Post('customers') customer(
    @CurrentUser() u: AuthUser,
    @Body() d: CustomerDto,
  ) {
    return this.service.customer(u, d);
  }
  @Post('preview') @HttpCode(200) quote(@Body() d: PreviewDto) {
    return this.service.preview(d);
  }
  @Post() create(@CurrentUser() u: AuthUser, @Body() d: BookingDto) {
    return this.service.create(u, d);
  }
  @Post(':id/payments') pay(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() d: PaymentDto,
  ) {
    return this.service.payment(u, id, d);
  }
  @Post(':id/deliver') deliver(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() d: RequestDto,
  ) {
    return this.service.deliver(u, id, d);
  }
  @Post(':id/return') returnTrial(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() d: RequestDto,
  ) {
    return this.service.returnTrial(u, id, d);
  }
  @Post(':id/to-account') toAccount(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() d: RequestDto,
  ) {
    return this.service.trialToAccount(u, id, d);
  }
  @Post(':id/cancel') cancel(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() d: CancelDto,
  ) {
    return this.service.cancel(u, id, d);
  }
}
@Module({
  controllers: [ReservationsController],
  providers: [ReservationsService],
})
export class ReservationsModule {}

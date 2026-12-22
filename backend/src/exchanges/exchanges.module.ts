import { Module } from '@nestjs/common';
import {
  ExchangesController,
  StoreCreditsController,
} from './exchanges.controller.js';
import { ExchangesService } from './exchanges.service.js';

@Module({
  controllers: [ExchangesController, StoreCreditsController],
  providers: [ExchangesService],
})
export class ExchangesModule {}

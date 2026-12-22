import { Module } from '@nestjs/common';
import { LegacyStockController } from './legacy-stock.controller.js';
import { LegacyStockService } from './legacy-stock.service.js';

@Module({
  controllers: [LegacyStockController],
  providers: [LegacyStockService],
})
export class LegacyStockModule {}

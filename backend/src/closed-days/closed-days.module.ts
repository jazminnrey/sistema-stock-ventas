import { Module } from '@nestjs/common';
import { ClosedDaysController } from './closed-days.controller.js';
import { ClosedDaysService } from './closed-days.service.js';

@Module({
  controllers: [ClosedDaysController],
  providers: [ClosedDaysService],
})
export class ClosedDaysModule {}

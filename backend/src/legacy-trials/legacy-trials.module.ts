import { Module } from '@nestjs/common';
import { LegacyTrialsController } from './legacy-trials.controller.js';
import { LegacyTrialsService } from './legacy-trials.service.js';

@Module({
  controllers: [LegacyTrialsController],
  providers: [LegacyTrialsService],
})
export class LegacyTrialsModule {}

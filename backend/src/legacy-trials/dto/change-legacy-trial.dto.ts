import { IsIn } from 'class-validator';
import { LegacyTrialStatus } from '@prisma/client';

/** PATCH /legacy-trials/:id (HU-31). */
export class ChangeLegacyTrialDto {
  @IsIn(Object.values(LegacyTrialStatus), {
    message: 'Elegí un estado válido',
  })
  status!: LegacyTrialStatus;
}

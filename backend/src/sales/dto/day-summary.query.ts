import { IsOptional } from 'class-validator';
import { IsDay } from '../../common/date-range.js';

/** GET /sales/summary (contrato S4 §3.4). */
export class DaySummaryQuery {
  /** Día en hora de Argentina. Por defecto, hoy. */
  @IsOptional()
  @IsDay()
  date?: string;
}

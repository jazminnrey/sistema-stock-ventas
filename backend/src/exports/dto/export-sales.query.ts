import { IsOptional } from 'class-validator';
import { IsDay, ValidRange } from '../../common/date-range.js';

/**
 * GET /exports/sales.xlsx (contrato S4 §3.6). `from` y `to` son obligatorios; si falta alguno, el servicio
 * responde un solo mensaje ("Elegí las fechas desde y hasta") en vez de uno por campo.
 */
export class ExportSalesQuery {
  @IsOptional()
  @IsDay()
  from?: string;

  @IsOptional()
  @IsDay()
  @ValidRange()
  to?: string;
}

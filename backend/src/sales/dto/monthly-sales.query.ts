import { Transform } from 'class-transformer';
import { IsOptional, ValidateBy } from 'class-validator';
import { todayInArgentina } from '../../common/date-range.js';

/** Primer año con ventas en la app (contrato S4 §3.5). */
export const FIRST_YEAR = 2026;
export const YEAR_MESSAGE = 'Elegí un año desde 2026 hasta el actual';

/** Año actual en hora de Argentina. */
export function currentYear(now = new Date()): number {
  return Number(todayInArgentina(now).slice(0, 4));
}

/** Un año entero desde 2026 hasta el actual (decisión de jazmin, HU-14). */
export function isSalesYear(value: unknown, now = new Date()): boolean {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= FIRST_YEAR &&
    value <= currentYear(now)
  );
}

/** GET /sales/monthly (contrato S4 §3.5). */
export class MonthlySalesQuery {
  /** Por defecto, el año actual. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && /^\d{1,6}$/.test(value)
      ? Number(value)
      : value,
  )
  // Una sola regla, así el mensaje no sale repetido.
  @ValidateBy(
    { name: 'isSalesYear', validator: { validate: (v) => isSalesYear(v) } },
    { message: YEAR_MESSAGE },
  )
  year?: number;
}

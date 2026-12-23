import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateBy,
} from 'class-validator';
import { DATE_MESSAGE, isDay } from '../../common/date-range.js';

export const YEAR_MESSAGE = 'Elegí un año válido';
const validYear = (year: unknown) =>
  typeof year === 'number' &&
  Number.isInteger(year) &&
  year >= 2026 &&
  year <= 2100;

/** GET /closed-days (contrato S5 §3.1). */
export class ListClosedDaysQuery {
  /** Por defecto, el año en curso en Argentina. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && /^\d{4}$/.test(value) ? Number(value) : value,
  )
  @ValidateBy(
    { name: 'closedDayYear', validator: { validate: validYear } },
    { message: YEAR_MESSAGE },
  )
  year?: number;
}

/** POST /closed-days (contrato S5 §3.1). */
export class CreateClosedDayDto {
  @ValidateBy({
    name: 'closedDayDate',
    validator: {
      validate: (v: unknown) =>
        isDay(v) && validYear(Number((v as string).slice(0, 4))),
      defaultMessage: (args) =>
        isDay(args!.value) ? YEAR_MESSAGE : DATE_MESSAGE,
    },
  })
  date: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : (value ?? ''),
  )
  @IsString({ message: 'Escribí el nombre del feriado' })
  @IsNotEmpty({ message: 'Escribí el nombre del feriado' })
  @MaxLength(60, { message: 'El nombre puede tener hasta 60 caracteres' })
  name: string = '';
}

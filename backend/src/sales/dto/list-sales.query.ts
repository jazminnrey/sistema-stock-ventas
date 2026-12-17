import { Transform } from 'class-transformer';
import {
  IsInt,
  IsISO8601,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { MAX_INT } from '../../products/dto/variant-input.dto.js';

const toInt = ({ value }: { value: unknown }) =>
  typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;

const DATE_MESSAGE = 'La fecha tiene que tener el formato aaaa-mm-dd';

/** GET /sales (contrato S3 §3.3). */
export class ListSalesQuery {
  /** Día en hora de Argentina. Por defecto, hoy. */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: DATE_MESSAGE })
  @IsISO8601({ strict: true }, { message: DATE_MESSAGE })
  date?: string;

  @IsOptional()
  @Transform(toInt)
  @IsInt({ message: 'La página tiene que ser un entero desde 1' })
  @Min(1, { message: 'La página tiene que ser un entero desde 1' })
  @Max(MAX_INT, { message: 'La página tiene que ser un entero desde 1' })
  page: number = 1;

  @IsOptional()
  @Transform(toInt)
  @IsInt({ message: 'El tamaño de página tiene que ser un entero de 1 a 100' })
  @Min(1, { message: 'El tamaño de página tiene que ser un entero de 1 a 100' })
  @Max(100, {
    message: 'El tamaño de página tiene que ser un entero de 1 a 100',
  })
  pageSize: number = 30;
}

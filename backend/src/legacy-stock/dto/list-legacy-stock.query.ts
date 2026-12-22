import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { LegacySeason } from '@prisma/client';
import { MAX_INT } from '../../products/dto/variant-input.dto.js';

const toInt = ({ value }: { value: unknown }) =>
  typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;

/** Sin ningún espacio ("CB1 -7" = "CB1-7"); si queda vacío, es como no mandarlo (no filtra). */
const withoutSpaces = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.replace(/\s+/g, '') || undefined : value;

const PAGE_MESSAGE = 'La página tiene que ser un entero desde 1';
const PAGE_SIZE_MESSAGE =
  'El tamaño de página tiene que ser un entero de 1 a 100';

/** GET /legacy-stock (contrato S4 §3.9). Todos opcionales. */
export class ListLegacyStockQuery {
  /** Contiene el texto en el artículo, sin importar mayúsculas ni espacios. */
  @IsOptional()
  @Transform(withoutSpaces)
  @IsString()
  q?: string;

  @IsOptional()
  @IsIn(Object.values(LegacySeason), { message: 'Elegí una temporada válida' })
  season?: LegacySeason;

  @IsOptional()
  @Transform(toInt)
  @IsInt({ message: PAGE_MESSAGE })
  @Min(1, { message: PAGE_MESSAGE })
  @Max(MAX_INT, { message: PAGE_MESSAGE })
  page: number = 1;

  @IsOptional()
  @Transform(toInt)
  @IsInt({ message: PAGE_SIZE_MESSAGE })
  @Min(1, { message: PAGE_SIZE_MESSAGE })
  @Max(100, { message: PAGE_SIZE_MESSAGE })
  pageSize: number = 50;
}

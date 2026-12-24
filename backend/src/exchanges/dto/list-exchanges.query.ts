import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsDay } from '../../common/date-range.js';
import { MAX_INT } from '../../products/dto/variant-input.dto.js';

const toInt = ({ value }: { value: unknown }) =>
  typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;

const PAGE_MESSAGE = 'La página tiene que ser un entero desde 1';
const PAGE_SIZE_MESSAGE =
  'El tamaño de página tiene que ser un entero de 1 a 100';

const SEARCH_MESSAGE = 'La búsqueda puede tener hasta 80 caracteres';

const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

class PageQuery {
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
  pageSize: number = 20;
}

/** GET /exchanges/candidates (contrato S5 §3.2). */
export class CandidatesQuery extends PageQuery {
  /** Palabras de la prenda (nombre, color o código) o de la clienta. Sin `q`: las últimas compras. */
  @IsOptional()
  @Transform(trimmed)
  @IsString({ message: SEARCH_MESSAGE })
  @MaxLength(80, { message: SEARCH_MESSAGE })
  q?: string;

  /** Día de la compra, en hora de Argentina. */
  @IsOptional()
  @IsDay()
  date?: string;
}

/** GET /store-credits (contrato S5 §3.6). */
export class ListStoreCreditsQuery extends PageQuery {
  @Transform(trimmed)
  @IsString({ message: 'Escribí el nombre de la clienta' })
  @IsNotEmpty({ message: 'Escribí el nombre de la clienta' })
  @MaxLength(80, { message: SEARCH_MESSAGE })
  q: string;

  /** `true`: solo los que se pueden usar hoy (contrato S5 §7). */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean({ message: 'El filtro de saldos tiene que ser true o false' })
  usable?: boolean;
}

/** GET /exchanges (contrato S5 §3.5). */
export class ListExchangesQuery extends PageQuery {
  /** `true`: solo los cambios sin venta identificada. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean({ message: 'El filtro sin venta tiene que ser true o false' })
  unlinked?: boolean;
}

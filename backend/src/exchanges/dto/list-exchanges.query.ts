import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { normalizeCode } from '../../products/dto/create-product.dto.js';
import { MAX_INT } from '../../products/dto/variant-input.dto.js';

const toInt = ({ value }: { value: unknown }) =>
  typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;

const PAGE_MESSAGE = 'La página tiene que ser un entero desde 1';
const PAGE_SIZE_MESSAGE =
  'El tamaño de página tiene que ser un entero de 1 a 100';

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
  @Transform(normalizeCode)
  @IsString({ message: 'Escribí el código de la prenda' })
  @IsNotEmpty({ message: 'Escribí el código de la prenda' })
  code: string;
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

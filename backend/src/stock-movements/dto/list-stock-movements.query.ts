import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  Matches,
  Max,
  Min,
  ValidateBy,
} from 'class-validator';
import { SaleChannel, StockMovementType } from '@prisma/client';
import { MAX_INT } from '../../products/dto/variant-input.dto.js';

const toInt = ({ value }: { value: unknown }) =>
  typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;

const DATE_MESSAGE = 'La fecha tiene que tener el formato aaaa-mm-dd';
const PAGE_MESSAGE = 'La página tiene que ser un entero desde 1';
const PAGE_SIZE_MESSAGE =
  'El tamaño de página tiene que ser un entero de 1 a 100';

/** `to` no puede ser anterior a `from` (contrato S4 §3.2). Como texto aaaa-mm-dd se comparan bien. */
function NotBeforeFrom() {
  return ValidateBy({
    name: 'notBeforeFrom',
    validator: {
      validate: (to: unknown, args) => {
        const from = (args!.object as ListStockMovementsQuery).from;
        return typeof from !== 'string' || typeof to !== 'string' || from <= to;
      },
      defaultMessage: () =>
        'La fecha desde no puede ser posterior a la fecha hasta',
    },
  });
}

/** GET /stock-movements (contrato S4 §3.2, §8 #6 y #7). */
export class ListStockMovementsQuery {
  @IsOptional()
  @Transform(toInt)
  @IsInt({ message: 'Elegí una prenda válida' })
  @Min(1, { message: 'Elegí una prenda válida' })
  @Max(MAX_INT, { message: 'Elegí una prenda válida' })
  productId?: number;

  @IsOptional()
  @Transform(toInt)
  @IsInt({ message: 'Elegí una prenda y talle válidos' })
  @Min(1, { message: 'Elegí una prenda y talle válidos' })
  @Max(MAX_INT, { message: 'Elegí una prenda y talle válidos' })
  variantId?: number;

  @IsOptional()
  @IsIn(Object.values(StockMovementType), {
    message: 'Elegí un tipo de movimiento válido',
  })
  type?: StockMovementType;

  /** Solo ventas y anulaciones de ese canal: deja afuera ingresos, ajustes y cargas. */
  @IsOptional()
  @IsIn(Object.values(SaleChannel), {
    message: 'El lugar de venta tiene que ser el local o Córdoba',
  })
  channel?: SaleChannel;

  /** Día en hora de Argentina, inclusive. */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: DATE_MESSAGE })
  @IsISO8601({ strict: true }, { message: DATE_MESSAGE })
  from?: string;

  /** Día en hora de Argentina, inclusive. */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: DATE_MESSAGE })
  @IsISO8601({ strict: true }, { message: DATE_MESSAGE })
  @NotBeforeFrom()
  to?: string;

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

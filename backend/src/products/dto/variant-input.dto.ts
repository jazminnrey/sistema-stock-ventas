import { Transform } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** El mayor entero que entra en una columna `Int` de PostgreSQL. */
export const MAX_INT = 2_147_483_647;

/** Talle, color y stock inicial de una variante (contrato S2 §3.3.3 y §3.4.1). */
export class VariantInputDto {
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  sizeId: number;

  /** Opcional, hasta 30. Se guarda sin espacios en los bordes; "" = sin color (§8 #6). */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(30)
  color?: string;

  /** Stock inicial: entero ≥ 0 (§8 #3). */
  @IsInt()
  @Min(0)
  @Max(MAX_INT)
  stock: number;
}

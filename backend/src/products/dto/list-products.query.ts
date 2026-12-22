import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { MAX_INT } from './variant-input.dto.js';

/** El query llega como texto: "12" → 12. Lo que no es un entero se deja como está y lo rechaza @IsInt. */
const toInt = ({ value }: { value: unknown }) =>
  typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;

/** Sin espacios en los bordes; si queda vacío, es como no mandarlo (no filtra). */
const trimOrSkip = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

/** Contrato S2 §3.3.1, más el proveedor de S4 §3.10.2. Todos opcionales. */
export class ListProductsQuery {
  /** Contiene el texto en el nombre o el código, sin importar mayúsculas (§8 #13). */
  @IsOptional()
  @Transform(trimOrSkip)
  @IsString()
  q?: string;

  @IsOptional()
  @Transform(toInt)
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  categoryId?: number;

  /** Solo las variantes de ese talle. */
  @IsOptional()
  @Transform(toInt)
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  sizeId?: number;

  /** Solo las variantes de ese color, sin importar mayúsculas. */
  @IsOptional()
  @Transform(trimOrSkip)
  @IsString()
  color?: string;

  /** "true": solo las variantes sin color (§8 #19). Junto con `color` no encuentra nada. */
  @IsOptional()
  @IsIn(['true', 'false'])
  noColor?: 'true' | 'false';

  /** Solo las prendas de ese proveedor (contrato S4 §3.10.2). */
  @IsOptional()
  @Transform(toInt)
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  supplierId?: number;

  /** "true": solo las prendas sin proveedor. Junto con `supplierId` no encuentra nada (S4 §3.10.2). */
  @IsOptional()
  @IsIn(['true', 'false'])
  noSupplier?: 'true' | 'false';

  /**
   * Solo las variantes con ese estado (HU-06, §8 #15): OUT con stock 0, LOW con 0 < stock ≤ mínimo,
   * LOW_OR_OUT con stock ≤ mínimo.
   */
  @IsOptional()
  @IsIn(['LOW', 'OUT', 'LOW_OR_OUT'])
  stockStatus?: 'LOW' | 'OUT' | 'LOW_OR_OUT';

  /** Solo cuenta para la jefa (§8 #14). */
  @IsOptional()
  @IsIn(['true', 'false'])
  includeInactive?: 'true' | 'false';

  @IsOptional()
  @Transform(toInt)
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  page: number = 1;

  /** De 1 a 100; por defecto 30 (§8 #12). */
  @IsOptional()
  @Transform(toInt)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 30;
}

import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  MAX_AMOUNT,
  MONEY,
  normalizeCode,
  NotNullIfPresent,
} from './create-product.dto.js';
import { MAX_INT } from './variant-input.dto.js';

/**
 * Contrato S2 §3.3.4: todos opcionales, mismas reglas que el alta. No cambia variantes ni stock.
 * `cost: null` borra el costo y `promoPrice: null` saca la promo.
 */
export class UpdateProductDto {
  @NotNullIfPresent()
  @Transform(normalizeCode)
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code?: string;

  @NotNullIfPresent()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @NotNullIfPresent()
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  categoryId?: number;

  @IsOptional()
  @IsNumber(MONEY)
  @Min(0)
  @Max(MAX_AMOUNT)
  cost?: number | null;

  @NotNullIfPresent()
  @IsNumber(MONEY)
  @IsPositive()
  @Max(MAX_AMOUNT)
  cashPrice?: number;

  @NotNullIfPresent()
  @IsNumber(MONEY)
  @Min(0)
  @Max(200)
  cardSurchargePct?: number;

  @NotNullIfPresent()
  @IsNumber(MONEY)
  @IsPositive()
  @Max(MAX_AMOUNT)
  cardPrice?: number;

  @IsOptional()
  @IsNumber(MONEY)
  @IsPositive()
  @Max(MAX_AMOUNT)
  promoPrice?: number | null;
}

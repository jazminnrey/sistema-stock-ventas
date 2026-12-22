import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  MAX_AMOUNT,
  MONEY,
  normalizeCode,
  NotNullIfPresent,
  QuantityPriceDto,
} from './create-product.dto.js';
import { MAX_INT } from './variant-input.dto.js';

/**
 * Contrato S2 §3.3.4: todos opcionales, mismas reglas que el alta. No cambia variantes ni stock.
 * `cost: null` borra el costo, `promoPrice: null` saca la promo y `supplierId: null` saca el proveedor.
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

  /** Proveedor activo (contrato S4 §3.10.2). `null` le saca el proveedor. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  supplierId?: number | null;

  /** "Solo contado" (S4 §3.10.2): sin precio tarjeta ni %. Por defecto `false`. */
  @NotNullIfPresent()
  @IsBoolean()
  cashOnly?: boolean;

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

  /** Precios por cantidad (contrato S4 §3.11.2). Reemplaza la lista entera: `[]` los quita. */
  @NotNullIfPresent()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => QuantityPriceDto)
  quantityPrices?: QuantityPriceDto[];
}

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
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { MAX_INT, VariantInputDto } from './variant-input.dto.js';

/** El mayor monto que entra en una columna Decimal(12,2). */
export const MAX_AMOUNT = 9_999_999_999.99;

/** Montos: number con hasta 2 decimales (contrato S2 §8 #11). */
export const MONEY = {
  maxDecimalPlaces: 2,
  allowNaN: false,
  allowInfinity: false,
};

/** Campo opcional que no acepta `null` (solo puede faltar). */
export const NotNullIfPresent = () =>
  ValidateIf((_o, value) => value !== undefined);

/** Código: sin espacios en los bordes y en mayúsculas (§8 #1). */
export const normalizeCode = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

/** Cuánto se cobra en total por llevar `quantity` unidades de la prenda (contrato S4 §3.11.2). */
export class QuantityPriceDto {
  @IsInt()
  @Min(2)
  @Max(99)
  quantity: number;

  @IsNumber(MONEY)
  @IsPositive()
  @Max(MAX_AMOUNT)
  totalPrice: number;
}

/** Contrato S2 §3.3.3. */
export class CreateProductDto {
  @Transform(normalizeCode)
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  categoryId: number;

  /** Proveedor activo (contrato S4 §3.10.2). `null` o ausente = sin proveedor. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  supplierId?: number | null;

  /** "Solo contado" (S4 §3.10.2): sin precio tarjeta ni %. Por defecto `false`. */
  @NotNullIfPresent()
  @IsBoolean()
  cashOnly?: boolean;

  /** Opcional; `null` o ausente = sin costo (§8 #7). */
  @IsOptional()
  @IsNumber(MONEY)
  @Min(0)
  @Max(MAX_AMOUNT)
  cost?: number | null;

  @IsNumber(MONEY)
  @IsPositive()
  @Max(MAX_AMOUNT)
  cashPrice: number;

  /** Si falta, el % por defecto del local (RF-17). Con `cashOnly`, no se manda. */
  @NotNullIfPresent()
  @IsNumber(MONEY)
  @Min(0)
  @Max(200)
  cardSurchargePct?: number;

  /** Si falta, se calcula sobre el efectivo (§8 #8 y #9). Con `cashOnly`, no se manda. */
  @NotNullIfPresent()
  @IsNumber(MONEY)
  @IsPositive()
  @Max(MAX_AMOUNT)
  cardPrice?: number;

  /** Opcional y mayor que 0; la fija la jefa, sin tope respecto del efectivo (§8 #10). */
  @IsOptional()
  @IsNumber(MONEY)
  @IsPositive()
  @Max(MAX_AMOUNT)
  promoPrice?: number | null;

  /** Precios por cantidad (contrato S4 §3.11.2): hasta 10, sin repetir la cantidad. */
  @NotNullIfPresent()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => QuantityPriceDto)
  quantityPrices?: QuantityPriceDto[];

  @NotNullIfPresent()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VariantInputDto)
  variants?: VariantInputDto[];
}

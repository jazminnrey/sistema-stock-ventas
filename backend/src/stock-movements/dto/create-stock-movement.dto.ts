import { Transform, Type } from 'class-transformer';
import {
  Allow,
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateBy,
  ValidateNested,
  type ValidationArguments,
} from 'class-validator';
import { StockMovementType } from '@prisma/client';
import { MAX_INT } from '../../products/dto/variant-input.dto.js';

/** Lo que se carga a mano (contrato S4 §3.1, §8 #1). El resto lo crean ventas, anulaciones y altas. */
export const MANUAL_MOVEMENT_TYPES: StockMovementType[] = [
  StockMovementType.RESTOCK,
  StockMovementType.ADJUSTMENT,
  StockMovementType.OWNER_WITHDRAWAL,
];

export const RESTOCK_QUANTITY_MESSAGE =
  'La cantidad tiene que ser un entero de 1 a 999';
export const ADJUSTMENT_QUANTITY_MESSAGE =
  'La cantidad del ajuste tiene que ser un entero de −999 a 999, distinto de 0';
export const WITHDRAWAL_QUANTITY_MESSAGE =
  'La cantidad del retiro tiene que ser un entero de −999 a −1';

/**
 * Ingreso: de 1 a 999. Ajuste: de −999 a 999 y distinto de 0, porque suma o resta (§8 #3).
 * Retiro de la jefa: de −999 a −1, porque siempre sale.
 */
export function isValidQuantity(
  type: StockMovementType,
  quantity: unknown,
): boolean {
  if (typeof quantity !== 'number' || !Number.isInteger(quantity)) return false;
  switch (type) {
    case StockMovementType.ADJUSTMENT:
      return quantity >= -999 && quantity <= 999 && quantity !== 0;
    case StockMovementType.OWNER_WITHDRAWAL:
      return quantity >= -999 && quantity <= -1;
    default:
      return quantity >= 1 && quantity <= 999;
  }
}

/**
 * Cantidades de las líneas según el `type` del cuerpo. Va en `items` y no en la línea, porque la línea no
 * sabe de qué tipo es el movimiento. Con un `type` inválido no dice nada: ya avisa el `@IsIn` del tipo.
 */
function ValidQuantities() {
  const typeOf = (args: ValidationArguments) =>
    (args.object as CreateStockMovementDto).type;
  return ValidateBy({
    name: 'validQuantities',
    validator: {
      validate: (items: unknown, args) => {
        const type = typeOf(args!);
        if (!MANUAL_MOVEMENT_TYPES.includes(type) || !Array.isArray(items)) {
          return true;
        }
        return items.every(
          (item: unknown) =>
            item === null ||
            typeof item !== 'object' ||
            isValidQuantity(type, (item as { quantity?: unknown }).quantity),
        );
      },
      defaultMessage: (args) => {
        switch (typeOf(args!)) {
          case StockMovementType.ADJUSTMENT:
            return ADJUSTMENT_QUANTITY_MESSAGE;
          case StockMovementType.OWNER_WITHDRAWAL:
            return WITHDRAWAL_QUANTITY_MESSAGE;
          default:
            return RESTOCK_QUANTITY_MESSAGE;
        }
      },
    },
  });
}

/** Una línea: variante y cantidad (contrato S4 §2, `StockMovementInput.items`). */
export class StockMovementItemDto {
  @IsInt({ message: 'Elegí una prenda y talle válidos' })
  @Min(1, { message: 'Elegí una prenda y talle válidos' })
  @Max(MAX_INT, { message: 'Elegí una prenda y talle válidos' })
  variantId: number;

  /** La valida `ValidQuantities` del cuerpo, que conoce el tipo. */
  @Allow()
  quantity: number;
}

/** POST /stock-movements (contrato S4 §3.1). */
export class CreateStockMovementDto {
  @IsIn(MANUAL_MOVEMENT_TYPES, {
    message: 'El movimiento tiene que ser un ingreso, un ajuste o un retiro',
  })
  type: StockMovementType;

  /** Obligatorio, de 1 a 200, sin espacios en los bordes (RF-13, §8 #2). */
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Escribí el motivo' })
  @MinLength(1, { message: 'Escribí el motivo' })
  @MaxLength(200, { message: 'El motivo puede tener hasta 200 caracteres' })
  reason: string;

  @IsArray({ message: 'Agregá al menos una prenda' })
  @ArrayMinSize(1, { message: 'Agregá al menos una prenda' })
  @ArrayMaxSize(50, { message: 'El movimiento puede tener hasta 50 líneas' })
  @ValidateNested({ each: true })
  @ValidQuantities()
  @Type(() => StockMovementItemDto)
  items: StockMovementItemDto[];
}

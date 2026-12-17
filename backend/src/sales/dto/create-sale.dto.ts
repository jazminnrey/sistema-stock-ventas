import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmpty,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaymentMethod } from '@prisma/client';
import { MAX_AMOUNT, MONEY } from '../../products/dto/create-product.dto.js';
import { MAX_INT } from '../../products/dto/variant-input.dto.js';

/**
 * Medios que acepta la venta hoy (HU-07): un pago a precio efectivo. El crédito con sus cuotas llega con
 * HU-08 y varios pagos con HU-09 (contrato S3 §3.2). No hay vales (§8 #2).
 */
export const HU07_METHODS: PaymentMethod[] = [
  PaymentMethod.CASH,
  PaymentMethod.DEBIT,
  PaymentMethod.TRANSFER,
  PaymentMethod.QR,
];

/** Una línea del carrito (contrato S3 §2, `SaleItemInput`). */
export class SaleItemInputDto {
  @IsInt({ message: 'Elegí una prenda y talle válidos' })
  @Min(1, { message: 'Elegí una prenda y talle válidos' })
  @Max(MAX_INT, { message: 'Elegí una prenda y talle válidos' })
  variantId: number;

  @IsInt({ message: 'La cantidad tiene que ser un entero de 1 a 999' })
  @Min(1, { message: 'La cantidad tiene que ser un entero de 1 a 999' })
  @Max(999, { message: 'La cantidad tiene que ser un entero de 1 a 999' })
  quantity: number;
}

/** Un pago (contrato S3 §2, `SalePaymentInput`). */
export class SalePaymentInputDto {
  @IsIn(HU07_METHODS, {
    message:
      'El medio de pago tiene que ser efectivo, débito, transferencia o QR',
  })
  method: PaymentMethod;

  @IsNumber(MONEY, {
    message: 'El monto tiene que ser un número con hasta 2 decimales',
  })
  @IsPositive({ message: 'El monto tiene que ser mayor que 0' })
  @Max(MAX_AMOUNT, { message: 'El monto es demasiado grande' })
  amount: number;

  /** Las cuotas son solo con crédito, que todavía no se acepta (HU-08). */
  @IsEmpty({ message: 'Las cuotas son solo para el pago con crédito' })
  installments?: number;

  /** Número de comprobante, etc. Sin espacios en los bordes; vacío = sin dato. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  })
  @IsString({ message: 'La referencia tiene que ser un texto' })
  @MaxLength(60, { message: 'La referencia puede tener hasta 60 caracteres' })
  reference?: string;
}

/** POST /sales (contrato S3 §3.2). `channel` y `notes` llegan con HU-11. */
export class CreateSaleDto {
  @IsArray({ message: 'Agregá al menos una prenda' })
  @ArrayMinSize(1, { message: 'Agregá al menos una prenda' })
  @ArrayMaxSize(50, { message: 'La venta puede tener hasta 50 líneas' })
  @ValidateNested({ each: true })
  @Type(() => SaleItemInputDto)
  items: SaleItemInputDto[];

  @IsArray({ message: 'Elegí el medio de pago' })
  @ArrayMinSize(1, { message: 'Elegí el medio de pago' })
  @ArrayMaxSize(1, {
    message: 'Por ahora la venta se cobra con un solo medio de pago',
  })
  @ValidateNested({ each: true })
  @Type(() => SalePaymentInputDto)
  payments: SalePaymentInputDto[];
}

import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsUUID,
  IsNumber,
  IsObject,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateBy,
  ValidateNested,
  type ValidationArguments,
} from 'class-validator';
import { PaymentMethod, SaleChannel } from '@prisma/client';
import { MAX_AMOUNT, MONEY } from '../../products/dto/create-product.dto.js';
import { MAX_INT } from '../../products/dto/variant-input.dto.js';

/** Medios de pago (contrato S3 §2). No hay vales (§8 #2): `VOUCHER` queda sin usar. */
export const PAYMENT_METHODS: PaymentMethod[] = [
  PaymentMethod.CASH,
  PaymentMethod.DEBIT,
  PaymentMethod.CREDIT,
  PaymentMethod.TRANSFER,
  PaymentMethod.QR,
];

/** Cuotas del crédito, todas al precio tarjeta (§9 P1). */
export const INSTALLMENTS = [1, 3, 6];

/** Con crédito: 1, 3 o 6. Con los demás medios: sin cuotas (como el CHECK de la base). */
export function ValidInstallments() {
  const isCredit = (args: ValidationArguments) =>
    (args.object as SalePaymentInputDto).method === PaymentMethod.CREDIT;
  return ValidateBy({
    name: 'validInstallments',
    validator: {
      validate: (value: unknown, args) =>
        isCredit(args!)
          ? INSTALLMENTS.includes(value as number)
          : value === undefined || value === null,
      defaultMessage: (args) =>
        isCredit(args!)
          ? 'Elegí 1, 3 o 6 cuotas'
          : 'Las cuotas son solo para el pago con crédito',
    },
  });
}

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
  @IsIn(PAYMENT_METHODS, {
    message:
      'El medio de pago tiene que ser efectivo, débito, crédito, transferencia o QR',
  })
  method: PaymentMethod;

  @IsNumber(MONEY, {
    message: 'El monto tiene que ser un número con hasta 2 decimales',
  })
  @IsPositive({ message: 'El monto tiene que ser mayor que 0' })
  @Max(MAX_AMOUNT, { message: 'El monto es demasiado grande' })
  amount: number;

  /** Obligatorias con crédito (1, 3 o 6); con los demás medios, no van. */
  @ValidInstallments()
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

/** Sin pagos solo si hay un saldo a favor, que puede cubrir todo (contrato S5 §7). */
function PaidSomehow() {
  return ValidateBy({
    name: 'paidSomehow',
    validator: {
      validate: (value: unknown, args) =>
        (Array.isArray(value) && value.length > 0) ||
        (args!.object as CreateSaleDto).storeCredit !== undefined,
      defaultMessage: () => 'Elegí el medio de pago',
    },
  });
}

/** El saldo a favor y lo que se gasta de él, según el preview (contrato S5 §7). */
export class SaleStoreCreditDto {
  @IsInt({ message: 'Elegí un saldo a favor válido' })
  @Min(1, { message: 'Elegí un saldo a favor válido' })
  @Max(MAX_INT, { message: 'Elegí un saldo a favor válido' })
  id: number;

  @IsNumber(MONEY, {
    message: 'El monto tiene que ser un número con hasta 2 decimales',
  })
  @IsPositive({ message: 'El monto tiene que ser mayor que 0' })
  @Max(MAX_AMOUNT, { message: 'El monto es demasiado grande' })
  amount: number;
}

/** POST /sales (contrato S3 §3.2). */
export class CreateSaleDto {
  @IsOptional()
  @IsUUID(undefined, { message: 'Falta el identificador del pedido' })
  requestId?: string;
  @IsOptional() @IsInt({ message: 'Revisá el turno' }) cashSessionId?: number;
  @IsArray({ message: 'Agregá al menos una prenda' })
  @ArrayMinSize(1, { message: 'Agregá al menos una prenda' })
  @ArrayMaxSize(50, { message: 'La venta puede tener hasta 50 líneas' })
  @ValidateNested({ each: true })
  @Type(() => SaleItemInputDto)
  items: SaleItemInputDto[];

  @IsArray({ message: 'Elegí el medio de pago' })
  @PaidSomehow()
  @ArrayMaxSize(4, { message: 'La venta puede tener hasta 4 medios de pago' })
  @ValidateNested({ each: true })
  @Type(() => SalePaymentInputDto)
  payments: SalePaymentInputDto[];

  /** Con saldo, `requestId` es obligatorio: un reintento no lo gasta dos veces. */
  @IsOptional()
  @IsObject({ message: 'Elegí un saldo a favor válido' })
  @ValidateNested()
  @Type(() => SaleStoreCreditDto)
  storeCredit?: SaleStoreCreditDto;

  /** Por defecto STORE. CORDOBA descuenta del mismo stock (RF-26, §8 #13). */
  @IsOptional()
  @IsIn([SaleChannel.STORE, SaleChannel.CORDOBA], {
    message: 'El lugar de venta tiene que ser el local o Córdoba',
  })
  channel?: SaleChannel;

  /** Opcional en cualquier venta (decisión de jazmin, HU-11). Para Córdoba: clienta, envío, etc. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  })
  @IsString({ message: 'La nota tiene que ser un texto' })
  @MaxLength(200, { message: 'La nota puede tener hasta 200 caracteres' })
  notes?: string;
}

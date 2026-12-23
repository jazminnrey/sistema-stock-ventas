import { Type, Transform } from 'class-transformer';
import {
  IsString,
  Length,
  IsUUID,
  IsInt,
  IsIn,
  Min,
  Max,
  IsOptional,
  IsNumber,
  ArrayMinSize,
  ArrayMaxSize,
  IsArray,
  ValidateNested,
  IsDefined,
  IsPositive,
  IsBoolean,
} from 'class-validator';
import { PaymentMethod, SaleChannel } from '@prisma/client';
import { RequestDto } from '../cash/cash.dto.js';
import {
  PAYMENT_METHODS,
  SaleItemInputDto,
  ValidInstallments,
} from '../sales/dto/create-sale.dto.js';
import { MAX_AMOUNT, MONEY } from '../products/dto/create-product.dto.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
/** Teléfono vacío o null: se borra (`null`). */
const phone = ({ value }: { value: unknown }) => {
  if (value === null) return null;
  const v = typeof value === 'string' ? value.trim() : value;
  return v === '' ? null : v;
};
const customer = { message: 'Elegí una clienta' };
const items = { message: 'Elegí entre 1 y 50 prendas' };
export const KINDS = ['RESERVATION', 'ACCOUNT', 'TRIAL'] as const;
export type Kind = (typeof KINDS)[number];

/**
 * Medios para señas, cuentas y prendas a prueba: los de la venta más PAYROLL (descontado del sueldo), que
 * el servicio deja solo a la jefa y en fichas con precio efectivo.
 */
export const BOOKING_METHODS: PaymentMethod[] = [
  ...PAYMENT_METHODS,
  PaymentMethod.PAYROLL,
];
export class BookingPaymentInputDto {
  @IsIn(BOOKING_METHODS, {
    message:
      'El medio de pago tiene que ser efectivo, débito, crédito, transferencia, QR o descontado del sueldo',
  })
  method: PaymentMethod;
  @IsNumber(MONEY, {
    message: 'El monto tiene que ser un número con hasta 2 decimales',
  })
  @IsPositive({ message: 'El monto tiene que ser mayor que 0' })
  @Max(MAX_AMOUNT, { message: 'El monto es demasiado grande' })
  amount: number;
  @ValidInstallments()
  installments?: number;
}

export class CustomerDto extends RequestDto {
  @Transform(trim)
  @IsString({ message: 'Ingresá el nombre' })
  @Length(1, 100, { message: 'Ingresá el nombre' })
  name: string;
  @Transform(phone)
  @IsOptional()
  @IsString({ message: 'Revisá el teléfono' })
  @Length(1, 40, { message: 'El teléfono puede tener hasta 40 caracteres' })
  phone?: string | null;
}
/** PATCH /customers/:id: sin requestId, repetirlo da lo mismo. */
export class UpdateCustomerDto {
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'Ingresá el nombre' })
  @Length(1, 100, { message: 'Ingresá el nombre' })
  name?: string;
  @Transform(phone)
  @IsOptional()
  @IsString({ message: 'Revisá el teléfono' })
  @Length(1, 40, { message: 'El teléfono puede tener hasta 40 caracteres' })
  phone?: string | null;
  /** Solo la jefa (contrato S7): fiado a precio efectivo y pago con descuento del sueldo. */
  @IsOptional()
  @IsBoolean({ message: 'Revisá si paga a precio efectivo' })
  cashPrice?: boolean;
}
export class QuoteDto {
  @IsArray(items)
  @ArrayMinSize(1, items)
  @ArrayMaxSize(50, items)
  @ValidateNested({ each: true })
  @Type(() => SaleItemInputDto)
  items: SaleItemInputDto[];
  /** RESERVATION (seña, precio efectivo) o ACCOUNT (fiado, precio tarjeta). */
  @IsOptional()
  @IsIn(KINDS, { message: 'Elegí seña, cuenta o a prueba' })
  kind?: Kind;
}
/** Vista previa: con la clienta, el fiado de una ficha con precio efectivo sale a ese precio. */
export class PreviewDto extends QuoteDto {
  @IsOptional()
  @IsInt(customer)
  @Min(1, customer)
  @Max(2147483647, customer)
  customerId?: number;
}
export class PaymentDto extends RequestDto {
  @IsDefined({ message: 'Ingresá el abono' })
  @ValidateNested()
  @Type(() => BookingPaymentInputDto)
  payment: BookingPaymentInputDto;
  @IsOptional() @IsInt({ message: 'Revisá el turno' }) cashSessionId?: number;
}
export class BookingDto extends QuoteDto {
  @IsUUID(undefined, { message: 'Falta el identificador del pedido' })
  requestId: string;
  /** Obligatorio en la seña; en la cuenta es la entrega del momento, opcional. */
  @IsOptional()
  @ValidateNested()
  @Type(() => BookingPaymentInputDto)
  payment?: BookingPaymentInputDto;
  /** Solo a prueba: STORE (Angy y Zoe, por defecto) o CORDOBA. */
  @IsOptional()
  @IsIn([SaleChannel.STORE, SaleChannel.CORDOBA], {
    message: 'Elegí local o Córdoba',
  })
  channel?: SaleChannel;
  @IsOptional() @IsInt({ message: 'Revisá el turno' }) cashSessionId?: number;
  @IsInt(customer)
  @Min(1, customer)
  @Max(2147483647, customer)
  customerId: number;
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Revisá el total' })
  total: number;
}
export class CancelDto extends RequestDto {
  @Transform(trim)
  @IsString({ message: 'Escribí el motivo' })
  @Length(1, 250, { message: 'Escribí el motivo' })
  reason: string;
}

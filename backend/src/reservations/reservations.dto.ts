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
} from 'class-validator';
import { RequestDto } from '../cash/cash.dto.js';
import {
  SaleItemInputDto,
  SalePaymentInputDto,
} from '../sales/dto/create-sale.dto.js';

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
export const KINDS = ['RESERVATION', 'ACCOUNT'] as const;
export type Kind = (typeof KINDS)[number];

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
  @IsIn(KINDS, { message: 'Elegí seña o cuenta' })
  kind?: Kind;
}
export class PaymentDto extends RequestDto {
  @IsDefined({ message: 'Ingresá el abono' })
  @ValidateNested()
  @Type(() => SalePaymentInputDto)
  payment: SalePaymentInputDto;
  @IsOptional() @IsInt({ message: 'Revisá el turno' }) cashSessionId?: number;
}
export class BookingDto extends QuoteDto {
  @IsUUID(undefined, { message: 'Falta el identificador del pedido' })
  requestId: string;
  /** Obligatorio en la seña; en la cuenta es la entrega del momento, opcional. */
  @IsOptional()
  @ValidateNested()
  @Type(() => SalePaymentInputDto)
  payment?: SalePaymentInputDto;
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

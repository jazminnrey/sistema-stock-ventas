import { Type, Transform } from 'class-transformer';
import {
  IsString,
  Length,
  IsUUID,
  IsInt,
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
const customer = { message: 'Elegí una clienta' };
const items = { message: 'Elegí entre 1 y 50 prendas' };
export class CustomerDto extends RequestDto {
  @Transform(trim)
  @IsString({ message: 'Ingresá el nombre' })
  @Length(1, 100, { message: 'Ingresá el nombre' })
  name: string;
  @Transform(trim)
  @IsString({ message: 'Ingresá el teléfono' })
  @Length(1, 40, { message: 'Ingresá el teléfono' })
  phone: string;
}
export class QuoteDto {
  @IsArray(items)
  @ArrayMinSize(1, items)
  @ArrayMaxSize(50, items)
  @ValidateNested({ each: true })
  @Type(() => SaleItemInputDto)
  items: SaleItemInputDto[];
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
  @IsDefined({ message: 'Ingresá el abono' })
  @ValidateNested()
  @Type(() => SalePaymentInputDto)
  payment: SalePaymentInputDto;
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

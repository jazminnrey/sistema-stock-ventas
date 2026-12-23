import { Transform } from 'class-transformer';
import {
  IsUUID,
  IsInt,
  IsIn,
  IsNumber,
  Min,
  Max,
  IsString,
  Length,
  ValidateIf,
} from 'class-validator';

const money = { maxDecimalPlaces: 2 };
const count = { message: 'Ingresá el efectivo contado' };
const amount = { message: 'Ingresá un importe mayor que cero' };
const reason = { message: 'Escribí el motivo' };
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
export class RequestDto {
  @IsUUID('all', { message: 'Falta el identificador del pedido' })
  requestId: string;
}
export class CountDto extends RequestDto {
  @IsNumber(money, count)
  @Min(0, count)
  @Max(9999999999.99, count)
  counted: number;
}
export class OpenDto extends CountDto {
  @IsIn(['MORNING', 'AFTERNOON'], { message: 'Elegí el turno' }) shift: string;
  @ValidateIf((_, v) => v !== undefined)
  @Transform(trim)
  @IsString(reason)
  @Length(1, 250, reason)
  reason?: string;
}
export class ReserveDto extends RequestDto {
  @IsNumber(money, count)
  @Min(0, count)
  @Max(9999999999.99, count)
  amount: number;
}
class MovementDto extends RequestDto {
  @IsInt({ message: 'Elegí el turno' })
  @Min(1, { message: 'Elegí el turno' })
  sessionId: number;
  @IsNumber(money, amount)
  @Min(0.01, amount)
  @Max(9999999999.99, amount)
  amount: number;
  @Transform(trim) @IsString(reason) @Length(1, 250, reason) reason: string;
  @IsIn(['DRAWER', 'RESERVE'], { message: 'Elegí el origen' }) source: string;
}
export class TransferDto extends MovementDto {
  @IsIn(['DRAWER', 'RESERVE'], { message: 'Elegí el destino' })
  destination: string;
}
export class OutflowDto extends MovementDto {
  @IsIn(['EXPENSE', 'WITHDRAWAL'], { message: 'Elegí gasto o retiro' })
  kind: string;
}
export class ApprovalDto extends RequestDto {
  @IsInt({ message: 'Revisá el conteo' })
  @Min(1, { message: 'Revisá el conteo' })
  attemptId: number;
}
export class JustifyDto extends ApprovalDto {
  @Transform(trim) @IsString(reason) @Length(1, 250, reason) reason: string;
}

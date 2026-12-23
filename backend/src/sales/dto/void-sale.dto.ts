import { Transform } from 'class-transformer';
import {
  IsOptional,
  IsUUID,
  IsBoolean,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';

/** POST /sales/:id/void (contrato S3 §3.5). Mensajes: decisión de jazmin (HU-10). */
export class VoidSaleDto {
  @IsOptional()
  @IsUUID(undefined, { message: 'Falta el identificador del pedido' })
  requestId?: string;
  @IsOptional()
  @IsBoolean({ message: 'Confirmá si el cobro fue ficticio' })
  fictitiousCashPayment?: boolean;
  // Sin motivo (o solo espacios) queda '' para que el mensaje sea "Escribí el motivo…".
  @Transform(({ value }: { value: unknown }) =>
    value === undefined || value === null
      ? ''
      : typeof value === 'string'
        ? value.trim()
        : value,
  )
  @IsString({ message: 'El motivo tiene que ser un texto' })
  @IsNotEmpty({ message: 'Escribí el motivo de la anulación' })
  @MaxLength(200, { message: 'El motivo puede tener hasta 200 caracteres' })
  // Si no viene, la clave no pasa por el Transform: arranca en '' para dar el mismo mensaje.
  reason: string = '';
}

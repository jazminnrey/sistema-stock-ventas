import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/**
 * Nombre del proveedor sin espacios en los bordes y con los del medio de a uno (contrato S4 §8 #25),
 * así "mayorista  x " y "Mayorista X" chocan en el índice único sin importar mayúsculas.
 */
export const normalizeSupplierName = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value;

/** Contrato S4 §3.10.1. */
export class CreateSupplierDto {
  /** De 1 a 60. Único sin importar mayúsculas. */
  @Transform(normalizeSupplierName)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name: string;
}

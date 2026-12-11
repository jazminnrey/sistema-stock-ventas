import { type PipeTransform, ValidationPipe } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { validationError } from './api-exception.js';

export const INVALID_ID_MESSAGE = 'El id tiene que ser un número';

/** Junta los mensajes de class-validator, incluidos los de objetos anidados. */
function flattenMessages(errors: ValidationError[]): string[] {
  return errors.flatMap((error) => [
    ...Object.values(error.constraints ?? {}),
    ...flattenMessages(error.children ?? []),
  ]);
}

/**
 * Validación global de cuerpos y queries. Un error responde 400 VALIDATION_ERROR con los
 * mensajes en `string[]` (contrato S1 §5).
 */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true, // descarta campos que no están en el DTO
    forbidNonWhitelisted: true, // y avisa con 400 si mandan de más
    transform: true,
    exceptionFactory: (errors) => validationError(flattenMessages(errors)),
  });
}

/** El mayor id que entra en una columna `Int` de PostgreSQL. */
const MAX_ID = 2_147_483_647;

/**
 * `:id` entero de 1 a 2147483647. Si no, 400 VALIDATION_ERROR. Sin el tope, un id enorme
 * llegaría a Prisma y terminaría en un 500.
 */
export class ParseIdPipe implements PipeTransform<string, number> {
  transform(value: string): number {
    const id = /^[1-9]\d{0,9}$/.test(value) ? Number(value) : NaN;
    if (!(id <= MAX_ID)) throw validationError([INVALID_ID_MESSAGE]);
    return id;
  }
}

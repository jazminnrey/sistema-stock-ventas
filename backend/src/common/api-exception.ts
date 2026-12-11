import { HttpException, HttpStatus } from '@nestjs/common';

/** Los `code` de error de la API (contrato S1 §5.1). Un `code` nuevo va primero al contrato del sprint. */
export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'INVALID_CREDENTIALS'
  | 'UNAUTHENTICATED'
  | 'SESSION_EXPIRED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'USER_NOT_FOUND'
  | 'USERNAME_TAKEN'
  | 'CANNOT_CHANGE_OWN_ROLE'
  | 'CANNOT_DEACTIVATE_SELF'
  | 'LAST_OWNER'
  | 'INTERNAL_ERROR';

/** Cuerpo de todo error de la API (contrato S1 §5). */
export interface ApiErrorBody {
  statusCode: number;
  code: ErrorCode;
  /** `string[]` solo con VALIDATION_ERROR. */
  message: string | string[];
}

/**
 * Error con su `code` del contrato. El filtro global lo responde tal cual:
 * `{ statusCode, code, message }`.
 */
export class ApiException extends HttpException {
  constructor(status: HttpStatus, code: ErrorCode, message: string | string[]) {
    super({ statusCode: status, code, message } satisfies ApiErrorBody, status);
  }
}

/** 400 VALIDATION_ERROR: el pedido no cumple las reglas. */
export function validationError(messages: string[]): ApiException {
  return new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', messages);
}

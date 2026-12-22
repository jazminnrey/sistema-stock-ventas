import { HttpException, HttpStatus } from '@nestjs/common';

/** Los `code` de error de la API (contrato S1 §5.1, S2 §5, S3 §5 y S4 §5). Un `code` nuevo va primero al contrato del sprint. */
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
  | 'INTERNAL_ERROR'
  // Sprint 2 (contrato S2 §5)
  | 'PRODUCT_NOT_FOUND'
  | 'PRODUCT_CODE_TAKEN'
  | 'CATEGORY_NOT_FOUND'
  | 'CATEGORY_NAME_TAKEN'
  | 'SIZE_NOT_FOUND'
  | 'DUPLICATE_VARIANT'
  | 'VARIANT_EXISTS'
  | 'VARIANT_NOT_FOUND'
  | 'VARIANT_HAS_STOCK'
  // Sprint 3 (contrato S3 §5)
  | 'VARIANT_NOT_AVAILABLE'
  | 'DUPLICATE_ITEM'
  | 'INSUFFICIENT_STOCK'
  | 'PAYMENTS_TOTAL_MISMATCH'
  | 'DUPLICATE_PAYMENT_METHOD'
  | 'SALE_NOT_FOUND'
  | 'SALE_ALREADY_VOIDED'
  // Sprint 4 (contrato S4 §5)
  | 'SUPPLIER_NAME_TAKEN'
  | 'SUPPLIER_NOT_FOUND'
  | 'CASH_ONLY_ITEM'
  | 'DUPLICATE_QUANTITY_PRICE'
  | 'UNASSIGNED_SIZE_NOT_ALLOWED';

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

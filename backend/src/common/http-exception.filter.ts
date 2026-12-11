import {
  type ArgumentsHost,
  BadRequestException,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Response } from 'express';
import { type ApiErrorBody, ApiException } from './api-exception.js';

export const INVALID_BODY_MESSAGE = 'El cuerpo del pedido no es válido';
export const ROUTE_NOT_FOUND_MESSAGE = 'No existe esa ruta';
export const INTERNAL_ERROR_MESSAGE = 'Algo salió mal. Probá de nuevo.';

/** Error del parser de JSON de Express (cuerpo mal formado). */
function isJsonParseError(exception: unknown): boolean {
  return (
    exception instanceof Error &&
    (exception as Error & { type?: string }).type === 'entity.parse.failed'
  );
}

/**
 * Arma todo error de la API con el formato del contrato S1 §5:
 * `{ statusCode, code, message }`.
 *
 * - `ApiException`: sale tal cual (ya trae su `code`).
 * - Excepción HTTP cuyo cuerpo es un objeto sin `message`: sale tal cual. Es el 503 de
 *   `GET /health` (`{ status, database }`), que el contrato deja fuera del formato (§3.1).
 * - Ruta inexistente: 404 NOT_FOUND.
 * - Cuerpo que no es JSON válido: 400 VALIDATION_ERROR.
 * - Cualquier otra cosa: 500 INTERNAL_ERROR, sin detalles internos (el detalle va al log).
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('HttpExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof ApiException) {
      res.status(exception.getStatus()).json(exception.getResponse());
      return;
    }

    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      if (typeof body === 'object' && body !== null && !('message' in body)) {
        res.status(exception.getStatus()).json(body);
        return;
      }
    }

    if (exception instanceof NotFoundException) {
      this.send(res, {
        statusCode: HttpStatus.NOT_FOUND,
        code: 'NOT_FOUND',
        message: ROUTE_NOT_FOUND_MESSAGE,
      });
      return;
    }

    if (
      isJsonParseError(exception) ||
      (exception instanceof BadRequestException &&
        isJsonParseError(exception.cause))
    ) {
      this.send(res, {
        statusCode: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: [INVALID_BODY_MESSAGE],
      });
      return;
    }

    this.logger.error(
      exception instanceof Error ? exception.message : String(exception),
      exception instanceof Error ? exception.stack : undefined,
    );
    this.send(res, {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_ERROR',
      message: INTERNAL_ERROR_MESSAGE,
    });
  }

  private send(res: Response, body: ApiErrorBody) {
    res.status(body.statusCode).json(body);
  }
}

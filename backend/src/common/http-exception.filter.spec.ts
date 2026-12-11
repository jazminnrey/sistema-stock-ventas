import {
  type ArgumentsHost,
  BadRequestException,
  HttpStatus,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiException } from './api-exception.js';
import { HttpExceptionFilter } from './http-exception.filter.js';

/** Respuesta de Express falsa: guarda el status y el cuerpo que se mandaron. */
function fakeHost() {
  const sent: { status?: number; body?: unknown } = {};
  const res = {
    status(code: number) {
      sent.status = code;
      return res;
    },
    json(body: unknown) {
      sent.body = body;
      return res;
    },
  };
  const host = {
    switchToHttp: () => ({ getResponse: () => res }),
  } as unknown as ArgumentsHost;
  return { host, sent };
}

describe('HttpExceptionFilter (contrato §5)', () => {
  const filter = new HttpExceptionFilter();

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('responde una ApiException tal cual, con su code', () => {
    const { host, sent } = fakeHost();
    filter.catch(
      new ApiException(
        HttpStatus.CONFLICT,
        'USERNAME_TAKEN',
        'Ya existe un usuario con ese nombre de usuario',
      ),
      host,
    );
    expect(sent).toEqual({
      status: 409,
      body: {
        statusCode: 409,
        code: 'USERNAME_TAKEN',
        message: 'Ya existe un usuario con ese nombre de usuario',
      },
    });
  });

  it('deja pasar el 503 de health sin cambiarlo (§3.1)', () => {
    const { host, sent } = fakeHost();
    filter.catch(
      new ServiceUnavailableException({ status: 'error', database: 'down' }),
      host,
    );
    expect(sent).toEqual({
      status: 503,
      body: { status: 'error', database: 'down' },
    });
  });

  it('una ruta inexistente da 404 NOT_FOUND', () => {
    const { host, sent } = fakeHost();
    filter.catch(new NotFoundException('Cannot GET /api/nada'), host);
    expect(sent).toEqual({
      status: 404,
      body: {
        statusCode: 404,
        code: 'NOT_FOUND',
        message: 'No existe esa ruta',
      },
    });
  });

  it('un cuerpo que no es JSON válido da 400 VALIDATION_ERROR', () => {
    const parseError = Object.assign(new SyntaxError('Unexpected end'), {
      type: 'entity.parse.failed',
    });
    const expected = {
      status: 400,
      body: {
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: ['El cuerpo del pedido no es válido'],
      },
    };
    for (const error of [
      parseError,
      new BadRequestException('Unexpected end', { cause: parseError }),
    ]) {
      const { host, sent } = fakeHost();
      filter.catch(error, host);
      expect(sent).toEqual(expected);
    }
  });

  it('un error no previsto da 500 INTERNAL_ERROR sin detalles internos', () => {
    const internal = {
      status: 500,
      body: {
        statusCode: 500,
        code: 'INTERNAL_ERROR',
        message: 'Algo salió mal. Probá de nuevo.',
      },
    };
    for (const error of [
      new Error('conexión a la base: password=secreto'),
      new BadRequestException('algo de un pipe sin code'),
      new PayloadTooLargeException(),
      'no es un Error',
    ]) {
      const { host, sent } = fakeHost();
      filter.catch(error, host);
      expect(sent).toEqual(internal);
    }
  });
});

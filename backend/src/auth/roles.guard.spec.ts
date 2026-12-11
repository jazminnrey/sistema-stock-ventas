import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiException } from '../common/api-exception.js';
import { RolesGuard } from './roles.guard.js';

function contextFor(role: string | undefined): ExecutionContext {
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({
      getRequest: () => ({ user: role ? { role } : undefined }),
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);

  it('deja pasar cuando la ruta no pide rol', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    expect(guard.canActivate(contextFor('EMPLOYEE'))).toBe(true);
  });

  it('deja pasar a la jefa en una ruta de jefa', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['OWNER']);
    expect(guard.canActivate(contextFor('OWNER'))).toBe(true);
  });

  it('frena a la empleada en una ruta de jefa', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['OWNER']);
    let thrown: unknown;
    try {
      guard.canActivate(contextFor('EMPLOYEE'));
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(ApiException);
    expect((thrown as ApiException).getResponse()).toEqual({
      statusCode: 403,
      code: 'FORBIDDEN',
      message: 'No tenés permiso para esta acción',
    });
  });
});

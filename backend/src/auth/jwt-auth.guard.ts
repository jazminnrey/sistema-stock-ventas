import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { UserRole } from '@prisma/client';
import { ApiException } from '../common/api-exception.js';
import { IS_PUBLIC_KEY } from '../common/decorators.js';
import { AuthService, sessionExpired } from './auth.service.js';

interface AccessPayload {
  sub: number;
  role: UserRole;
  sid: number;
}

/**
 * Guard global: toda ruta pide un access token válido salvo las marcadas con @Public().
 * Además revisa que la sesión siga abierta, así una baja o un cambio de contraseña
 * cortan el acceso enseguida (RF-02, RF-03).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const header: string | undefined = request.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    if (!token) {
      throw new ApiException(
        HttpStatus.UNAUTHORIZED,
        'UNAUTHENTICATED',
        'Falta iniciar sesión',
      );
    }

    let payload: AccessPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessPayload>(token);
    } catch {
      throw sessionExpired();
    }
    const user = {
      id: payload.sub,
      role: payload.role,
      sessionId: payload.sid,
    };
    if (!(await this.auth.isSessionActive(user))) {
      throw sessionExpired();
    }
    request.user = user;
    return true;
  }
}

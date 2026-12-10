import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { UserRole } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user.js';

export const IS_PUBLIC_KEY = 'isPublic';
/** La ruta no pide sesión (login, refresh, health). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const ROLES_KEY = 'roles';
/** Solo las usuarias con alguno de estos roles pueden usar la ruta (RF-06, tabla 4.9). */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

/** La usuaria de la sesión, tomada del access token. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser =>
    ctx.switchToHttp().getRequest().user,
);

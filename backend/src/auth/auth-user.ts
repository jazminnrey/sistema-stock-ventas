import type { UserRole } from '@prisma/client';

/** Lo que viaja en el access token y queda en request.user. */
export interface AuthUser {
  id: number;
  role: UserRole;
  /** Sesión de la que salió el token: al revocarla, el token deja de valer. */
  sessionId: number;
}

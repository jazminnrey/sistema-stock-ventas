import { createHash, randomBytes } from 'node:crypto';

/** Token de renovación: 48 bytes aleatorios. En la base solo se guarda su hash. */
export function newRefreshToken(): string {
  return randomBytes(48).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

import { HttpStatus, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import type { User } from '@prisma/client';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { authConfig } from './auth.config.js';
import type { AuthUser } from './auth-user.js';
import { hashToken, newRefreshToken } from './token.util.js';

export interface PublicUser {
  id: number;
  name: string;
  username: string;
  role: User['role'];
}

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
  user: PublicUser;
}

/** Hash fijo para comparar cuando el usuario no existe: así tarda lo mismo y no revela cuáles existen. */
const DUMMY_HASH = bcrypt.hashSync('usuario-inexistente', 10);

/** 401 SESSION_EXPIRED: token vencido o inválido, sesión cerrada o refresh inválido (contrato §5.1). */
export function sessionExpired(): ApiException {
  return new ApiException(
    HttpStatus.UNAUTHORIZED,
    'SESSION_EXPIRED',
    'Sesión vencida',
  );
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    role: user.role,
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  /** RF-04: solo usuarias activas, con usuario y contraseña. */
  async login(username: string, password: string): Promise<SessionTokens> {
    const user = await this.prisma.user.findUnique({
      where: { username: username.trim().toLowerCase() },
    });
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok || !user.active) {
      throw new ApiException(
        HttpStatus.UNAUTHORIZED,
        'INVALID_CREDENTIALS',
        'Usuario o contraseña incorrectos',
      );
    }
    return this.openSession(user);
  }

  /** Cambia el token de renovación por uno nuevo (rotación) y emite otro access token. */
  async refresh(refreshToken: string | undefined): Promise<SessionTokens> {
    if (!refreshToken) throw sessionExpired();
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(refreshToken) },
      include: { user: true },
    });
    if (
      !session ||
      session.revokedAt ||
      session.expiresAt <= new Date() ||
      !session.user.active
    ) {
      throw sessionExpired();
    }
    const token = newRefreshToken();
    await this.prisma.session.update({
      where: { id: session.id },
      data: { tokenHash: hashToken(token) },
    });
    return {
      accessToken: await this.signAccess(session.user, session.id),
      refreshToken: token,
      refreshExpiresAt: session.expiresAt,
      user: toPublicUser(session.user),
    };
  }

  /** RF-05. */
  async logout(sessionId: number): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Para cada request: el token vale si su sesión sigue abierta y la usuaria activa. */
  async isSessionActive(user: AuthUser): Promise<boolean> {
    const session = await this.prisma.session.findUnique({
      where: { id: user.sessionId },
      select: {
        revokedAt: true,
        expiresAt: true,
        userId: true,
        user: { select: { active: true } },
      },
    });
    return (
      !!session &&
      session.userId === user.id &&
      !session.revokedAt &&
      session.expiresAt > new Date() &&
      session.user.active
    );
  }

  async me(userId: number): Promise<PublicUser> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    return toPublicUser(user);
  }

  private async openSession(user: User): Promise<SessionTokens> {
    const { sessionTtlSeconds } = authConfig();
    const token = newRefreshToken();
    const expiresAt = new Date(Date.now() + sessionTtlSeconds * 1000);
    const session = await this.prisma.session.create({
      data: { userId: user.id, tokenHash: hashToken(token), expiresAt },
    });
    return {
      accessToken: await this.signAccess(user, session.id),
      refreshToken: token,
      refreshExpiresAt: expiresAt,
      user: toPublicUser(user),
    };
  }

  private signAccess(user: User, sessionId: number): Promise<string> {
    return this.jwt.signAsync({
      sub: user.id,
      role: user.role,
      sid: sessionId,
    });
  }
}

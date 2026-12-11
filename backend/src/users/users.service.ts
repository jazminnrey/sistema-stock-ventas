import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { authConfig } from '../auth/auth.config.js';
import { toPublicUser } from '../auth/auth.service.js';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateUserDto } from './dto/create-user.dto.js';
import type { UpdateUserDto } from './dto/update-user.dto.js';

type Db = Prisma.TransactionClient;

/** Clave del lock de "cambios que pueden dejar al local sin jefa". */
const OWNERS_LOCK_KEY = 1001;

/**
 * Hace de a una las operaciones que pueden sacar una jefa (cambio de rol y baja), hasta el
 * final de la transacción. Sin esto, dos jefas que se pasan a empleada una a la otra al mismo
 * tiempo verían cada una a la otra como "jefa que queda" y el local se quedaría sin jefa.
 */
async function lockOwners(tx: Db) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${OWNERS_LOCK_KEY})`;
}

/** Gestión de usuarias por la jefa (RF-01 a RF-03). */
@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const users = await this.prisma.user.findMany({
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
    });
    return users.map((u) => ({ ...toPublicUser(u), active: u.active }));
  }

  async create(dto: CreateUserDto) {
    try {
      const user = await this.prisma.user.create({
        data: {
          name: dto.name.trim(),
          username: dto.username,
          passwordHash: await bcrypt.hash(
            dto.password,
            authConfig().bcryptCost,
          ),
          role: dto.role,
        },
      });
      return { ...toPublicUser(user), active: user.active };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'USERNAME_TAKEN',
          'Ya existe un usuario con ese nombre de usuario',
        );
      }
      throw error;
    }
  }

  async update(id: number, dto: UpdateUserDto, actorId: number) {
    // El hash se calcula antes de abrir la transacción: es lento y no conviene tener el lock tomado.
    const passwordHash = dto.password
      ? await bcrypt.hash(dto.password, authConfig().bcryptCost)
      : undefined;
    return this.prisma.$transaction(async (tx) => {
      await lockOwners(tx);
      const user = await this.find(id, tx);
      // Primero el propio rol: la jefa nunca se lo cambia, haya una jefa o varias (§8.3 #4).
      if (id === actorId && dto.role && dto.role !== user.role) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'CANNOT_CHANGE_OWN_ROLE',
          'No podés cambiar tu propio rol',
        );
      }
      if (
        dto.role &&
        dto.role !== UserRole.OWNER &&
        user.role === UserRole.OWNER
      ) {
        await this.ensureAnotherActiveOwner(id, tx);
      }
      const updated = await tx.user.update({
        where: { id },
        data: { name: dto.name?.trim(), role: dto.role, passwordHash },
      });
      // Contraseña o rol nuevos: se cierran sus sesiones para que entre de nuevo.
      if (dto.password || (dto.role && dto.role !== user.role)) {
        await tx.session.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      return { ...toPublicUser(updated), active: updated.active };
    });
  }

  /** Baja lógica: no entra más, pero sus ventas quedan (RF-03). */
  async deactivate(id: number, actorId: number) {
    if (id === actorId) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'CANNOT_DEACTIVATE_SELF',
        'No podés darte de baja a vos misma',
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await lockOwners(tx);
      const user = await this.find(id, tx);
      if (user.role === UserRole.OWNER) {
        await this.ensureAnotherActiveOwner(id, tx);
      }
      await tx.user.update({ where: { id }, data: { active: false } });
      await tx.session.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
  }

  async reactivate(id: number) {
    await this.find(id);
    const user = await this.prisma.user.update({
      where: { id },
      data: { active: true },
    });
    return { ...toPublicUser(user), active: user.active };
  }

  private async find(id: number, db: Db = this.prisma) {
    const user = await db.user.findUnique({ where: { id } });
    if (!user) {
      throw new ApiException(
        HttpStatus.NOT_FOUND,
        'USER_NOT_FOUND',
        'No existe ese usuario',
      );
    }
    return user;
  }

  private async ensureAnotherActiveOwner(exceptId: number, db: Db) {
    const owners = await db.user.count({
      where: { role: UserRole.OWNER, active: true, id: { not: exceptId } },
    });
    if (owners === 0) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'LAST_OWNER',
        'Tiene que quedar al menos una jefa activa',
      );
    }
  }
}

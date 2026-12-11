import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { authConfig } from '../auth/auth.config.js';
import { toPublicUser } from '../auth/auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateUserDto } from './dto/create-user.dto.js';
import type { UpdateUserDto } from './dto/update-user.dto.js';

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
        throw new ConflictException('Ya existe una usuaria con ese usuario');
      }
      throw error;
    }
  }

  async update(id: number, dto: UpdateUserDto, actorId: number) {
    const user = await this.find(id);
    if (
      dto.role &&
      dto.role !== UserRole.OWNER &&
      user.role === UserRole.OWNER
    ) {
      await this.ensureAnotherActiveOwner(id);
    }
    if (id === actorId && dto.role && dto.role !== user.role) {
      throw new BadRequestException('No podés cambiar tu propio rol');
    }
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: {
          name: dto.name?.trim(),
          role: dto.role,
          passwordHash: dto.password
            ? await bcrypt.hash(dto.password, authConfig().bcryptCost)
            : undefined,
        },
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
    if (id === actorId)
      throw new BadRequestException('No podés darte de baja a vos misma');
    const user = await this.find(id);
    if (user.role === UserRole.OWNER) await this.ensureAnotherActiveOwner(id);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id }, data: { active: false } }),
      this.prisma.session.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
  }

  async reactivate(id: number) {
    await this.find(id);
    const user = await this.prisma.user.update({
      where: { id },
      data: { active: true },
    });
    return { ...toPublicUser(user), active: user.active };
  }

  private async find(id: number) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('No existe esa usuaria');
    return user;
  }

  private async ensureAnotherActiveOwner(exceptId: number) {
    const owners = await this.prisma.user.count({
      where: { role: UserRole.OWNER, active: true, id: { not: exceptId } },
    });
    if (owners === 0)
      throw new BadRequestException(
        'Tiene que quedar al menos una jefa activa',
      );
  }
}

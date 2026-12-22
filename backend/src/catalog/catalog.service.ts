import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface SizeView {
  id: number;
  label: string;
  kind: 'LETTER' | 'NUMBER' | 'ONE_SIZE' | 'UNASSIGNED';
  sortOrder: number;
}

export interface CategoryView {
  id: number;
  name: string;
}

/** Clave del lock que hace de a una las altas de categorías (nombre único sin importar mayúsculas). */
const CATEGORIES_LOCK_KEY = 2001;

/** Talles y categorías (RF-07, RF-10; contrato S2 §3.1 y §3.2). */
@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  /** Los talles del seed, por `sortOrder`: Único, letras, números y "Sin talle" al final (S4 §3.7). */
  listSizes(): Promise<SizeView[]> {
    return this.prisma.size.findMany({
      select: { id: true, label: true, kind: true, sortOrder: true },
      orderBy: { sortOrder: 'asc' },
    });
  }

  /** Solo las activas, por nombre. */
  listCategories(): Promise<CategoryView[]> {
    return this.prisma.category.findMany({
      where: { active: true },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Crea una categoría (§8 #2). El índice único de la base distingue mayúsculas, así que el
   * "sin importar mayúsculas" se controla acá, de a una alta por vez para que dos pedidos
   * simultáneos no creen "Jeans" y "jeans".
   */
  createCategory(name: string): Promise<CategoryView> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${CATEGORIES_LOCK_KEY})`;
      const existing = await tx.category.findFirst({
        where: { name: { equals: name, mode: 'insensitive' } },
        select: { id: true },
      });
      if (existing) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'CATEGORY_NAME_TAKEN',
          'Ya existe esa categoría',
        );
      }
      return tx.category.create({
        data: { name },
        select: { id: true, name: true },
      });
    });
  }
}

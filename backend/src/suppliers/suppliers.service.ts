import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Contrato S4 §2. */
export interface SupplierView {
  id: number;
  name: string;
}

/** Ordena por nombre sin importar mayúsculas ni acentos, como lee una persona. */
export function byName(a: SupplierView, b: SupplierView): number {
  return a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });
}

/** Proveedores de las prendas (RF-07, RF-11; contrato S4 §3.10.1). Solo el nombre. */
@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Los activos, por nombre sin importar mayúsculas. */
  async list(): Promise<SupplierView[]> {
    const suppliers = await this.prisma.supplier.findMany({
      where: { active: true },
      select: { id: true, name: true },
    });
    return suppliers.sort(byName);
  }

  /**
   * Crea un proveedor. El nombre ya viene normalizado por el DTO; el índice único en `lower(name)`
   * de la base decide si se repite, también con dos altas al mismo tiempo.
   */
  async create(name: string): Promise<SupplierView> {
    try {
      return await this.prisma.supplier.create({
        data: { name },
        select: { id: true, name: true },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'SUPPLIER_NAME_TAKEN',
          'Ya existe ese proveedor',
        );
      }
      throw error;
    }
  }
}

import { HttpStatus, Injectable } from '@nestjs/common';
import { SizeKind, StockMovementType } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user.js';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { VariantInputDto } from './dto/variant-input.dto.js';
import { toVariantView, type VariantView } from './product-view.js';
import {
  productNotFound,
  sizeNotFound,
  storeSettings,
  unassignedSizeNotAllowed,
} from './products.service.js';

/** Talles y colores de una prenda (RF-10; contrato S2 §3.4). */
@Injectable()
export class VariantsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * POST /products/:id/variants (§3.4.1). Si ya existe activa con ese talle y color (sin importar
   * mayúsculas, §8 #6): 409. Si existe dada de baja, se reactiva la misma con el stock nuevo (§8 #17).
   * Se puede agregar aunque la prenda esté dada de baja.
   */
  async add(
    productId: number,
    dto: VariantInputDto,
    actor: AuthUser,
  ): Promise<VariantView> {
    const color = dto.color ?? '';
    return this.prisma.$transaction(async (tx) => {
      // Un alta de variante por prenda a la vez: el índice único distingue mayúsculas y el
      // control de "Rojo" = "rojo" se hace acá.
      const locked = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM products WHERE id = ${productId} FOR UPDATE`;
      if (locked.length === 0) throw productNotFound();
      const size = await tx.size.findUnique({ where: { id: dto.sizeId } });
      if (!size) throw sizeNotFound();
      if (size.kind === SizeKind.UNASSIGNED) throw unassignedSizeNotAllowed();

      const existing = await tx.productVariant.findFirst({
        where: {
          productId,
          sizeId: dto.sizeId,
          color: { equals: color, mode: 'insensitive' },
        },
      });
      if (existing?.active) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'VARIANT_EXISTS',
          'Esa prenda ya tiene ese talle y color',
        );
      }

      const variant = existing
        ? await tx.productVariant.update({
            where: { id: existing.id },
            data: { active: true, stock: dto.stock },
            include: { size: true },
          })
        : await tx.productVariant.create({
            data: { productId, sizeId: dto.sizeId, color, stock: dto.stock },
            include: { size: true },
          });
      // La dada de baja tenía stock 0 (§8 #5); igual se registra la diferencia real.
      const quantity = dto.stock - (existing?.stock ?? 0);
      if (quantity !== 0) {
        await tx.stockMovement.create({
          data: {
            variantId: variant.id,
            type: StockMovementType.INITIAL_LOAD,
            quantity,
            stockAfter: dto.stock,
            reason: existing
              ? 'Reactivación de la variante'
              : 'Alta de la variante',
            userId: actor.id,
          },
        });
      }
      const { lowStockThreshold } = await storeSettings(tx);
      return toVariantView(variant, lowStockThreshold);
    });
  }

  /** DELETE /products/:id/variants/:variantId (§3.4.2): baja lógica, solo con stock 0 (§8 #5). */
  async deactivate(productId: number, variantId: number): Promise<void> {
    const variant = await this.prisma.productVariant.findFirst({
      where: { id: variantId, productId },
      select: { id: true },
    });
    if (!variant) {
      throw new ApiException(
        HttpStatus.NOT_FOUND,
        'VARIANT_NOT_FOUND',
        'No existe esa variante',
      );
    }
    // Condicional: si el stock cambió entre la lectura y la baja, no se da de baja.
    const { count } = await this.prisma.productVariant.updateMany({
      where: { id: variantId, stock: 0 },
      data: { active: false },
    });
    if (count === 0) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VARIANT_HAS_STOCK',
        'Para dar de baja la variante, su stock tiene que estar en 0',
      );
    }
  }
}

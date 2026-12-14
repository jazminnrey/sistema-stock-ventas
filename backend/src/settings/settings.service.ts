import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UpdateSettingsDto } from './dto/update-settings.dto.js';

/** Contrato S2 §2. */
export interface StoreSettingsView {
  defaultCardSurchargePct: number;
  lowStockThreshold: number;
}

/** Fila única de la configuración del local; la crea el seed. */
const SETTINGS_ID = 1;

/** Configuración del local (RF-12, RF-17; contrato S2 §3.6). */
@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<StoreSettingsView> {
    return toView(
      await this.prisma.storeSettings.findUniqueOrThrow({
        where: { id: SETTINGS_ID },
      }),
    );
  }

  /**
   * Cambia lo que venga. Cambiar el % por defecto no recalcula las prendas que ya existen: cada una
   * guarda el suyo y el nuevo se usa en las próximas cargas (RF-17).
   */
  async update(dto: UpdateSettingsDto): Promise<StoreSettingsView> {
    return toView(
      await this.prisma.storeSettings.update({
        where: { id: SETTINGS_ID },
        data: {
          defaultCardSurchargePct: dto.defaultCardSurchargePct,
          lowStockThreshold: dto.lowStockThreshold,
        },
      }),
    );
  }
}

function toView(settings: {
  defaultCardSurchargePct: { toNumber(): number };
  lowStockThreshold: number;
}): StoreSettingsView {
  return {
    defaultCardSurchargePct: settings.defaultCardSurchargePct.toNumber(),
    lowStockThreshold: settings.lowStockThreshold,
  };
}

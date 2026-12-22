import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SizeKind, UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

/** Levanta la app igual que main.ts, contra la base de pruebas. */
export async function createTestApp(): Promise<{
  app: INestApplication;
  prisma: PrismaService;
}> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  // La validación global y el filtro de errores vienen con AppModule.
  await app.init();
  return { app, prisma: app.get(PrismaService) };
}

/** Deja la base vacía. TRUNCATE no dispara los triggers de historial (son por fila). */
export async function resetDatabase(prisma: PrismaService) {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  const list = tables.map((t) => `"${t.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE ${list} RESTART IDENTITY CASCADE`);
}

export const PASSWORD = 'clave-de-prueba';

export async function createUser(
  prisma: PrismaService,
  username: string,
  role: UserRole,
) {
  return prisma.user.create({
    data: {
      name: username,
      username,
      role,
      passwordHash: await bcrypt.hash(PASSWORD, 4),
    },
  });
}

/**
 * Talles y configuración del local, como los deja el seed (contrato S2 §3.1): Único, XS a XXXL y 34 a
 * 60 de a 2, y "Sin talle" (S4 §3.7, lo crea su migración); recargo 35% y mínimo de stock 2.
 */
export async function seedCatalog(prisma: PrismaService) {
  await prisma.storeSettings.create({
    data: { id: 1, defaultCardSurchargePct: 35, lowStockThreshold: 2 },
  });
  const letters = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
  const numbers = Array.from({ length: 14 }, (_, i) => String(34 + i * 2));
  await prisma.size.createMany({
    data: [
      { label: 'Único', kind: SizeKind.ONE_SIZE, sortOrder: 0 },
      ...letters.map((label, i) => ({
        label,
        kind: SizeKind.LETTER,
        sortOrder: 10 + i,
      })),
      ...numbers.map((label, i) => ({
        label,
        kind: SizeKind.NUMBER,
        sortOrder: 100 + i,
      })),
      { label: 'Sin talle', kind: SizeKind.UNASSIGNED, sortOrder: 1000 },
    ],
  });
}

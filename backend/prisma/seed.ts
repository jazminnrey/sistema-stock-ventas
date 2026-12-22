// Carga inicial de la base: npm run db:seed
// Es idempotente: se puede correr varias veces sin duplicar nada.
//
// - Configuración del local (recargo de tarjeta 35%, aviso de poco stock).
// - Catálogo de talles: letras, números del 34 al 60, talle único y "Sin talle" (solo para la
//   importación de la planilla, contrato S4 §3.7; también lo crea su migración).
// - Usuaria jefa inicial (datos en el .env; la contraseña nunca se commitea).
// - Con SEED_DEMO_DATA=true, empleada y prendas de prueba (solo desarrollo).
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, SizeKind, UserRole } from '@prisma/client';

const prisma = new PrismaClient({
  adapter: new PrismaPg(process.env.DATABASE_URL!),
});

const BCRYPT_COST = Number(process.env.BCRYPT_COST ?? 10);

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Falta la variable ${name} en el .env`);
  return value;
}

const LETTER_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
const NUMBER_SIZES = Array.from({ length: 14 }, (_, i) => String(34 + i * 2)); // 34 a 60

async function seedSettings() {
  await prisma.storeSettings.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1, defaultCardSurchargePct: 35, lowStockThreshold: 2 },
  });
}

async function seedSizes() {
  const sizes = [
    { label: 'Único', kind: SizeKind.ONE_SIZE, sortOrder: 0 },
    ...LETTER_SIZES.map((label, i) => ({
      label,
      kind: SizeKind.LETTER,
      sortOrder: 10 + i,
    })),
    ...NUMBER_SIZES.map((label, i) => ({
      label,
      kind: SizeKind.NUMBER,
      sortOrder: 100 + i,
    })),
    { label: 'Sin talle', kind: SizeKind.UNASSIGNED, sortOrder: 1000 },
  ];
  for (const size of sizes) {
    await prisma.size.upsert({
      where: { label: size.label },
      update: {},
      create: size,
    });
  }
}

async function upsertUser(
  name: string,
  username: string,
  password: string,
  role: UserRole,
) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  return prisma.user.upsert({
    where: { username },
    update: {},
    create: { name, username, passwordHash, role },
  });
}

async function seedOwner() {
  return upsertUser(
    required('SEED_OWNER_NAME'),
    required('SEED_OWNER_USERNAME').toLowerCase(),
    required('SEED_OWNER_PASSWORD'),
    UserRole.OWNER,
  );
}

async function seedDemo(ownerId: number) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SEED_DEMO_DATA no se usa en producción');
  }
  const demoPassword = required('SEED_DEMO_PASSWORD');
  await upsertUser(
    'Empleada de prueba',
    'empleada',
    demoPassword,
    UserRole.EMPLOYEE,
  );

  const [remeras, jeans] = await Promise.all(
    ['Remeras', 'Jeans'].map((name) =>
      prisma.category.upsert({ where: { name }, update: {}, create: { name } }),
    ),
  );
  const sizes = Object.fromEntries(
    (await prisma.size.findMany()).map((s) => [s.label, s.id]),
  );

  const demo = [
    {
      code: 'DEMO-001',
      name: 'Remera modal negra',
      categoryId: remeras.id,
      cost: 6000,
      cash: 12000,
      variants: [
        ['S', 'Negro', 3],
        ['M', 'Negro', 5],
        ['L', 'Negro', 1],
      ],
    },
    {
      code: 'DEMO-002',
      name: 'Remera lisa blanca',
      categoryId: remeras.id,
      cost: 5000,
      cash: 10000,
      variants: [['Único', 'Blanco', 4]],
    },
    {
      code: 'DEMO-003',
      name: 'Jean mom celeste',
      categoryId: jeans.id,
      cost: 15000,
      cash: 32000,
      variants: [
        ['38', 'Celeste', 2],
        ['40', 'Celeste', 0],
        ['56', 'Celeste', 1],
      ],
    },
  ] as const;

  for (const p of demo) {
    const exists = await prisma.product.findUnique({ where: { code: p.code } });
    if (exists) continue;
    const pct = 35;
    // Prenda, variantes y movimientos juntos: si algo falla no queda la prenda a medias.
    await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          code: p.code,
          name: p.name,
          categoryId: p.categoryId,
          cost: p.cost,
          cashPrice: p.cash,
          cardPrice: Math.round(p.cash * (1 + pct / 100)),
          cardSurchargePct: pct,
        },
      });
      for (const [size, color, stock] of p.variants) {
        const variant = await tx.productVariant.create({
          data: { productId: product.id, sizeId: sizes[size], color, stock },
        });
        if (stock === 0) continue; // un movimiento siempre mueve al menos 1 unidad
        await tx.stockMovement.create({
          data: {
            variantId: variant.id,
            type: 'INITIAL_LOAD',
            quantity: stock,
            stockAfter: stock,
            reason: 'Datos de prueba',
            userId: ownerId,
          },
        });
      }
    });
  }
}

async function main() {
  await seedSettings();
  await seedSizes();
  const owner = await seedOwner();
  if (process.env.SEED_DEMO_DATA === 'true') await seedDemo(owner.id);
  console.log('Seed listo');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

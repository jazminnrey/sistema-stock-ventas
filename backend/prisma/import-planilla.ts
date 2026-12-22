// Importa las prendas y el stock de la planilla "CB - BASE DATOS GENERAL" (HU-16, RF-15; contrato S4
// §3.8 y §8 #14 a #21, #34 a #40). Se corre una vez, desde la PC de jazmin:
//
//   npm run db:import -- --file <CSV de la planilla> --categories <CSV de categorías> --user <usuario>
//                        [--skip <código>]... [--cash-only <código>]... [--apply]
//
// Sin --apply no guarda nada: muestra qué haría. Con --apply guarda todo en una transacción: o entra
// todo o nada. Un código que ya está en la app se saltea, así que se puede volver a correr.
//
// Los dos CSV tienen datos reales: no se commitean ni se usan en las pruebas (usan uno ficticio).
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { parse } from 'csv-parse/sync';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  Prisma,
  PrismaClient,
  SizeKind,
  StockMovementType,
  UserRole,
} from '@prisma/client';

type Db = Prisma.TransactionClient;

/** Columnas A a J de la pestaña "BASE DE DATOS" (§3.8). De la K en adelante se ignora. */
export const HEADERS = [
  'CODIGO',
  'CODIGO_BARRA',
  'CATEGORIA',
  'DESCRIPCION',
  'PROVEEDOR',
  'PRECIO COSTO',
  'PRECIO PROMO',
  'PRECIO EFECTIVO',
  'PRECIO TARJETA',
  'CANTIDAD',
];
const COL = {
  code: 0,
  category: 2,
  description: 3,
  supplier: 4,
  cost: 5,
  promo: 6,
  cash: 7,
  card: 8,
  quantity: 9,
};

/** §8 #36: las ofertas entran "solo contado", sin precio tarjeta, sin % y sin promo. */
export const CASH_ONLY_GROUP = 104;
/** §8 #20: sin precio tarjeta, efectivo × 1,35 redondeado a $10. */
const MISSING_CARD_SURCHARGE = new Prisma.Decimal(35);
/** Motivo del movimiento `INITIAL_LOAD` (CA-16.2). */
export const IMPORT_REASON = 'Importado de la planilla';
const NO_IMPORT = 'NO IMPORTAR';
/** El mayor monto que entra en Decimal(12,2). */
const MAX_AMOUNT = new Prisma.Decimal('9999999999.99');
/** Los mismos largos que piden las altas de la app (S2 §3.3.3, §3.2.2; S4 §8 #25). */
const MAX_CODE = 40;
const MAX_NAME = 120;
const MAX_CATEGORY = 40;
const MAX_SUPPLIER = 60;
/** El mismo lock que usa el alta de categorías (CatalogService), para no crear "Jeans" y "jeans". */
const CATEGORIES_LOCK_KEY = 2001;

/** Error que corta todo sin guardar nada: archivo mal armado, usuaria inválida, falta el talle. */
export class ImportError extends Error {}

export interface ImportOptions {
  file: string;
  categories: string;
  user: string;
  skip: string[];
  cashOnly: string[];
  apply: boolean;
}

export interface SkippedRow {
  row: number;
  code: string;
  reason: string;
  detail?: string;
}

export interface RowWarning {
  row: number;
  code: string;
  message: string;
}

export interface ImportReport {
  applied: boolean;
  products: number;
  units: number;
  cashOnlyCodes: string[];
  newCategories: string[];
  suppliers: { name: string; products: number; isNew: boolean }[];
  skipped: SkippedRow[];
  warnings: RowWarning[];
}

/** Motivos de las filas salteadas (§3.8), para agruparlas en el resumen. */
export const SKIP = {
  flag: 'Salteada con --skip',
  repeated: 'Código repetido en la planilla',
  longCode: `Código de más de ${MAX_CODE} caracteres`,
  noGroup: 'No se entiende el grupo del código',
  noImport: `Grupo ${NO_IMPORT}`,
  noCategory: 'Grupo sin equivalencia en el archivo de categorías',
  badQuantity: 'Cantidad que no se entiende',
  noStock: 'Stock 0',
  badAmount: 'Monto que no se entiende',
  noCashPrice: 'Sin precio efectivo',
  exists: 'El código ya está cargado en la app',
  noName: 'Sin nombre (CATEGORIA y DESCRIPCION vacías)',
  longName: `Nombre de más de ${MAX_NAME} caracteres`,
  longSupplier: `Proveedor de más de ${MAX_SUPPLIER} caracteres`,
  surchargeOutOfRange: 'Recargo fuera de 0 a 200%',
} as const;

// ---------------------------------------------------------------------------------------------
// Lectura de celdas
// ---------------------------------------------------------------------------------------------

/** Espacios de los bordes afuera y los del medio (también saltos de línea) de a uno. */
export function collapseSpaces(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Monto de la planilla (§3.8): sin `$` ni espacios. Con `.` y `,`, el último es el decimal. Con uno
 * solo, son miles si después de cada uno hay exactamente 3 cifras, y decimal si aparece una vez con 1 o
 * 2 cifras. `null` = vacío; `undefined` = no se entiende (la fila se saltea: nunca se adivina).
 */
export function parseAmount(raw: string): Prisma.Decimal | null | undefined {
  const text = raw.replace(/[\s$]/g, '');
  if (text === '') return null;
  if (!/^\d[\d.,]*$/.test(text)) return undefined;

  const lastDot = text.lastIndexOf('.');
  const lastComma = text.lastIndexOf(',');
  let digits: string;
  if (lastDot >= 0 && lastComma >= 0) {
    const decimalSep = lastDot > lastComma ? '.' : ',';
    const thousandsSep = decimalSep === '.' ? ',' : '.';
    const parts = text.split(decimalSep);
    if (parts.length !== 2 || !/^\d{1,2}$/.test(parts[1])) return undefined;
    const groups = parts[0].split(thousandsSep);
    if (!groups.slice(1).every((g) => /^\d{3}$/.test(g))) return undefined;
    digits = `${groups.join('')}.${parts[1]}`;
  } else if (lastDot >= 0 || lastComma >= 0) {
    const parts = text.split(lastDot >= 0 ? '.' : ',');
    if (parts.slice(1).every((p) => /^\d{3}$/.test(p))) {
      digits = parts.join('');
    } else if (parts.length === 2 && /^\d{1,2}$/.test(parts[1])) {
      digits = `${parts[0]}.${parts[1]}`;
    } else {
      return undefined;
    }
  } else {
    digits = text;
  }
  const value = new Prisma.Decimal(digits);
  return value.gt(MAX_AMOUNT) ? undefined : value;
}

/** CANTIDAD (§3.8): entero ≥ 0; vacía = 0; `undefined` = no se entiende. */
export function parseQuantity(raw: string): number | undefined {
  const text = raw.trim();
  if (text === '') return 0;
  if (!/^\d+$/.test(text)) return undefined;
  const value = Number(text);
  return value <= 2_147_483_647 ? value : undefined;
}

/** Grupo del código (§8 #17): `CB01-…` y `CB-01-…` son el grupo 1. `undefined` si no tiene. */
export function codeGroup(code: string): number | undefined {
  const match = /^CB-?(\d+)-/.exec(code);
  return match ? Number(match[1]) : undefined;
}

/** Precio tarjeta calculado (S2 §8 #8): efectivo × (1 + % / 100), al múltiplo de $10 más cercano. */
export function cardPriceFrom(
  cashPrice: Prisma.Decimal,
  pct: Prisma.Decimal,
): Prisma.Decimal {
  return cashPrice
    .mul(pct.div(100).add(1))
    .div(10)
    .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP)
    .mul(10);
}

/** % de recargo de la planilla (§8 #20): (tarjeta ÷ efectivo − 1) × 100, con 2 decimales. */
export function surchargePct(
  cashPrice: Prisma.Decimal,
  cardPrice: Prisma.Decimal,
): Prisma.Decimal {
  return cardPrice
    .div(cashPrice)
    .sub(1)
    .mul(100)
    .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

// ---------------------------------------------------------------------------------------------
// Archivos
// ---------------------------------------------------------------------------------------------

/**
 * Lee un CSV en UTF-8 (con o sin BOM). El separador (`,` o `;`) sale de la fila de encabezados, la
 * primera que empieza con `firstHeader`. Devuelve una fila por cada fila de la planilla.
 */
export function readCsv(
  path: string,
  firstHeader: string,
  label: string,
): string[][] {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    throw new ImportError(`No se puede leer ${label}: ${path}`);
  }
  text = text.replace(/^\uFEFF/, '');
  const headerLine = text.split(/\r?\n/).find((line) =>
    line
      .replace(/^["\s]+/, '')
      .toUpperCase()
      .startsWith(firstHeader.toUpperCase()),
  );
  if (headerLine === undefined) {
    throw new ImportError(
      `${label}: no hay una fila de encabezados que empiece con ${firstHeader}`,
    );
  }
  const commas = headerLine.split(',').length;
  const semicolons = headerLine.split(';').length;
  if (commas === semicolons) {
    throw new ImportError(
      `${label}: no se entiende si el separador es "," o ";"`,
    );
  }
  try {
    return parse(text, {
      delimiter: commas > semicolons ? ',' : ';',
      relax_column_count: true,
      skip_empty_lines: false,
    }) as string[][];
  } catch (error) {
    throw new ImportError(
      `${label}: el CSV está mal armado (${(error as Error).message})`,
    );
  }
}

/**
 * CSV de categorías (§8 #38): `grupo;categoría`, con esa fila de encabezado. `null` = NO IMPORTAR.
 */
export function readCategoryMap(path: string): Map<number, string | null> {
  const label = 'el archivo de categorías';
  const records = readCsv(path, 'grupo', label);
  const headerIndex = records.findIndex(
    (r) => (r[0] ?? '').trim().toLowerCase() === 'grupo',
  );
  if (headerIndex < 0) {
    throw new ImportError(`En ${label}, falta la fila "grupo;categoría"`);
  }
  const header = records[headerIndex].map((c) => c.trim().toLowerCase());
  if (!['categoría', 'categoria'].includes(header[1] ?? '')) {
    throw new ImportError(
      `En ${label}, la fila ${headerIndex + 1} tiene que ser "grupo;categoría"`,
    );
  }
  const map = new Map<number, string | null>();
  records.slice(headerIndex + 1).forEach((record, i) => {
    const row = headerIndex + 2 + i;
    const groupText = (record[0] ?? '').trim();
    const category = (record[1] ?? '').trim();
    if (groupText === '' && category === '') return;
    if (!/^\d+$/.test(groupText)) {
      throw new ImportError(
        `En ${label}, fila ${row}: el grupo "${groupText}" no es un número`,
      );
    }
    const group = Number(groupText);
    if (map.has(group)) {
      throw new ImportError(
        `En ${label}, fila ${row}: el grupo ${group} está repetido`,
      );
    }
    if (category === '' || category.length > MAX_CATEGORY) {
      throw new ImportError(
        `En ${label}, fila ${row}: la categoría tiene que tener de 1 a ${MAX_CATEGORY} caracteres`,
      );
    }
    map.set(group, category.toUpperCase() === NO_IMPORT ? null : category);
  });
  return map;
}

/** Pestaña "BASE DE DATOS" (§3.8): controla los encabezados y devuelve las filas con su número. */
export function readSheet(path: string): { row: number; cells: string[] }[] {
  const label = 'la planilla';
  const records = readCsv(path, HEADERS[0], label);
  const headerIndex = records.findIndex(
    (r) => (r[0] ?? '').trim().toUpperCase() === HEADERS[0],
  );
  if (headerIndex < 0) {
    throw new ImportError(
      `En ${label}, falta la fila de encabezados (${HEADERS[0]}…)`,
    );
  }
  const header = records[headerIndex].slice(0, HEADERS.length);
  const found = header.map((c) => c.trim());
  if (
    found.length !== HEADERS.length ||
    found.some((c, i) => c !== HEADERS[i])
  ) {
    throw new ImportError(
      `En ${label}, la fila ${headerIndex + 1} tiene que tener las columnas ${HEADERS.join(', ')}; tiene ${found.join(', ')}`,
    );
  }
  return records
    .slice(headerIndex + 1)
    .map((cells, i) => ({ row: headerIndex + 2 + i, cells }));
}

// ---------------------------------------------------------------------------------------------
// Qué entra
// ---------------------------------------------------------------------------------------------

interface PlannedProduct {
  code: string;
  name: string;
  categoryKey: string;
  supplierKey: string | null;
  cashOnly: boolean;
  cost: Prisma.Decimal | null;
  cashPrice: Prisma.Decimal;
  cardPrice: Prisma.Decimal | null;
  promoPrice: Prisma.Decimal | null;
  cardSurchargePct: Prisma.Decimal | null;
  quantity: number;
}

interface Plan {
  userId: number;
  sizeId: number;
  products: PlannedProduct[];
  /** Por nombre en minúsculas: el id si ya existe en la app, o el nombre a crear. */
  categories: Map<string, { id: number | null; name: string }>;
  suppliers: Map<string, { id: number | null; name: string }>;
  skipped: SkippedRow[];
  warnings: RowWarning[];
}

const money = (value: Prisma.Decimal) =>
  `$ ${value.toNumber().toLocaleString('es-AR')}`;

async function buildPlan(
  db: Db,
  options: ImportOptions,
  sheet: { row: number; cells: string[] }[],
  categoryMap: Map<number, string | null>,
): Promise<Plan> {
  const username = options.user.trim().toLowerCase();
  const user = await db.user.findUnique({ where: { username } });
  if (!user || !user.active || user.role !== UserRole.OWNER) {
    throw new ImportError(
      `La usuaria "${options.user}" no existe, está dada de baja o no es jefa`,
    );
  }
  const size = await db.size.findFirst({
    where: { kind: SizeKind.UNASSIGNED },
  });
  if (!size) {
    throw new ImportError(
      'Falta el talle "Sin talle": corré las migraciones (npm run db:deploy)',
    );
  }

  const existingCodes = new Set(
    (await db.product.findMany({ select: { code: true } })).map((p) =>
      p.code.toUpperCase(),
    ),
  );
  const categories = new Map<string, { id: number | null; name: string }>();
  for (const c of await db.category.findMany()) {
    categories.set(c.name.toLowerCase(), { id: c.id, name: c.name });
  }
  const inactiveCategories = new Set(
    (await db.category.findMany({ where: { active: false } })).map((c) =>
      c.name.toLowerCase(),
    ),
  );
  const suppliers = new Map<string, { id: number | null; name: string }>();
  for (const s of await db.supplier.findMany()) {
    suppliers.set(s.name.toLowerCase(), { id: s.id, name: s.name });
  }

  const skipCodes = new Set(options.skip.map((c) => c.trim().toUpperCase()));
  const cashOnlyCodes = new Set(
    options.cashOnly.map((c) => c.trim().toUpperCase()),
  );
  const seen = new Map<string, number>();
  const plan: Plan = {
    userId: user.id,
    sizeId: size.id,
    products: [],
    categories: new Map(),
    suppliers: new Map(),
    skipped: [],
    warnings: [],
  };

  for (const { row, cells } of sheet) {
    const cell = (i: number) => String(cells[i] ?? '');
    const code = cell(COL.code).trim().toUpperCase();
    if (code === '') continue; // §3.8: las filas sin código se ignoran
    const skip = (reason: string, detail?: string) =>
      plan.skipped.push({ row, code, reason, ...(detail ? { detail } : {}) });

    const firstRow = seen.get(code);
    if (firstRow !== undefined) {
      skip(SKIP.repeated, `ya está en la fila ${firstRow}`);
      continue;
    }
    seen.set(code, row);
    if (skipCodes.has(code)) {
      skip(SKIP.flag);
      continue;
    }
    if (code.length > MAX_CODE) {
      skip(SKIP.longCode);
      continue;
    }
    const group = codeGroup(code);
    if (group === undefined) {
      skip(SKIP.noGroup);
      continue;
    }
    if (!categoryMap.has(group)) {
      skip(SKIP.noCategory, `grupo ${group}`);
      continue;
    }
    const categoryName = categoryMap.get(group);
    if (categoryName === null || categoryName === undefined) {
      skip(SKIP.noImport, `grupo ${group}`);
      continue;
    }
    const quantity = parseQuantity(cell(COL.quantity));
    if (quantity === undefined) {
      skip(SKIP.badQuantity, `"${cell(COL.quantity)}"`);
      continue;
    }
    if (quantity === 0) {
      skip(SKIP.noStock);
      continue;
    }
    const amounts = {
      'PRECIO COSTO': cell(COL.cost),
      'PRECIO PROMO': cell(COL.promo),
      'PRECIO EFECTIVO': cell(COL.cash),
      'PRECIO TARJETA': cell(COL.card),
    };
    const parsed = Object.entries(amounts).map(
      ([column, raw]) => [column, raw, parseAmount(raw)] as const,
    );
    const bad = parsed.find(([, , value]) => value === undefined);
    if (bad) {
      skip(SKIP.badAmount, `${bad[0]} "${bad[1]}"`);
      continue;
    }
    const [cost, promo, cash, card] = parsed.map(([, , v]) => v ?? null);
    if (cash === null || cash.isZero()) {
      skip(SKIP.noCashPrice);
      continue;
    }
    if (existingCodes.has(code)) {
      skip(SKIP.exists);
      continue;
    }
    const name = collapseSpaces(
      `${cell(COL.category)} ${cell(COL.description)}`,
    );
    if (name === '') {
      skip(SKIP.noName);
      continue;
    }
    if (name.length > MAX_NAME) {
      skip(SKIP.longName);
      continue;
    }

    const warnings: string[] = [];
    let supplierName: string | null = collapseSpaces(cell(COL.supplier));
    if (supplierName === '') {
      supplierName = null;
    } else if (/^\d+$/.test(supplierName)) {
      warnings.push(
        `Proveedor "${supplierName}" es solo un número: entra sin proveedor`,
      );
      supplierName = null;
    } else if (supplierName.length > MAX_SUPPLIER) {
      skip(SKIP.longSupplier);
      continue;
    }

    // Fuera de las ofertas, respetar el precio si ya lo completaron en la planilla.
    const cashOnly =
      group === CASH_ONLY_GROUP || (card === null && cashOnlyCodes.has(code));
    let cardPrice: Prisma.Decimal | null = null;
    let cardSurchargePct: Prisma.Decimal | null = null;
    const promoPrice =
      group === CASH_ONLY_GROUP || promo === null || promo.isZero()
        ? null
        : promo;
    if (!cashOnly) {
      if (card === null) {
        cardSurchargePct = MISSING_CARD_SURCHARGE;
        cardPrice = cardPriceFrom(cash, MISSING_CARD_SURCHARGE);
        warnings.push(
          `Sin precio tarjeta: se calcula con 35% (${money(cardPrice)})`,
        );
      } else {
        cardPrice = card;
        cardSurchargePct = surchargePct(cash, card);
        if (cardSurchargePct.lt(0) || cardSurchargePct.gt(200)) {
          skip(SKIP.surchargeOutOfRange, `${cardSurchargePct.toString()}%`);
          continue;
        }
        if (cardSurchargePct.lt(10) || cardSurchargePct.gt(60)) {
          warnings.push(`Recargo de ${cardSurchargePct.toString()}%`);
        }
      }
    }
    if (promoPrice?.gte(cash)) {
      warnings.push(
        `Promo (${money(promoPrice)}) mayor o igual al efectivo (${money(cash)})`,
      );
    }
    const costPrice = cost === null || cost.isZero() ? null : cost;
    if (costPrice?.gt(cash)) {
      warnings.push(
        `Costo (${money(costPrice)}) mayor que el efectivo (${money(cash)})`,
      );
    } else if (costPrice?.lt(cash.mul('0.05'))) {
      warnings.push(
        `Costo (${money(costPrice)}) menor al 5% del efectivo (${money(cash)})`,
      );
    }

    const categoryKey = categoryName.toLowerCase();
    if (inactiveCategories.has(categoryKey)) {
      throw new ImportError(
        `La categoría "${categoryName}" está dada de baja en la app: reactivala o cambiá el archivo de categorías`,
      );
    }
    if (!plan.categories.has(categoryKey)) {
      plan.categories.set(
        categoryKey,
        categories.get(categoryKey) ?? { id: null, name: categoryName },
      );
    }
    const supplierKey = supplierName?.toLowerCase() ?? null;
    if (supplierKey !== null && !plan.suppliers.has(supplierKey)) {
      plan.suppliers.set(
        supplierKey,
        suppliers.get(supplierKey) ?? { id: null, name: supplierName! },
      );
    }
    for (const message of warnings) plan.warnings.push({ row, code, message });
    plan.products.push({
      code,
      name,
      categoryKey,
      supplierKey,
      cashOnly,
      cost: costPrice,
      cashPrice: cash,
      cardPrice,
      promoPrice,
      cardSurchargePct,
      quantity,
    });
  }
  return plan;
}

/** Guarda lo planeado. Corre adentro de la transacción de `runImport`. */
async function writePlan(db: Db, plan: Plan): Promise<void> {
  const categoryIds = new Map<string, number>();
  for (const [key, category] of plan.categories) {
    const id =
      category.id ??
      (await db.category.create({ data: { name: category.name } })).id;
    categoryIds.set(key, id);
  }
  const supplierIds = new Map<string, number>();
  for (const [key, supplier] of plan.suppliers) {
    const id =
      supplier.id ??
      (await db.supplier.create({ data: { name: supplier.name } })).id;
    supplierIds.set(key, id);
  }
  for (const p of plan.products) {
    const prices = {
      cost: p.cost,
      cashPrice: p.cashPrice,
      cardPrice: p.cardPrice,
      promoPrice: p.promoPrice,
      cardSurchargePct: p.cardSurchargePct,
    };
    await db.product.create({
      data: {
        code: p.code,
        name: p.name,
        categoryId: categoryIds.get(p.categoryKey)!,
        supplierId:
          p.supplierKey === null ? null : supplierIds.get(p.supplierKey)!,
        cashOnly: p.cashOnly,
        ...prices,
        variants: {
          create: {
            sizeId: plan.sizeId,
            color: '',
            stock: p.quantity,
            stockMovements: {
              create: {
                type: StockMovementType.INITIAL_LOAD,
                quantity: p.quantity,
                stockAfter: p.quantity,
                reason: IMPORT_REASON,
                userId: plan.userId,
              },
            },
          },
        },
        priceHistory: { create: { ...prices, changedById: plan.userId } },
      },
      select: { id: true },
    });
  }
}

function toReport(plan: Plan, applied: boolean): ImportReport {
  const counts = new Map<string, number>();
  for (const p of plan.products) {
    if (p.supplierKey !== null)
      counts.set(p.supplierKey, (counts.get(p.supplierKey) ?? 0) + 1);
  }
  return {
    applied,
    products: plan.products.length,
    units: plan.products.reduce((sum, p) => sum + p.quantity, 0),
    cashOnlyCodes: plan.products.filter((p) => p.cashOnly).map((p) => p.code),
    newCategories: [...plan.categories.values()]
      .filter((c) => c.id === null)
      .map((c) => c.name),
    suppliers: [...plan.suppliers.entries()]
      .map(([key, s]) => ({
        name: s.name,
        products: counts.get(key) ?? 0,
        isNew: s.id === null,
      }))
      .sort((a, b) =>
        a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }),
      ),
    skipped: plan.skipped,
    warnings: plan.warnings,
  };
}

/**
 * Lee los dos archivos y arma lo que entra. Sin `apply` no escribe nada. Con `apply`, todo (lectura
 * incluida, para que nadie cargue un código en el medio) va en una transacción (RNF-08).
 */
export async function runImport(
  prisma: PrismaClient,
  options: ImportOptions,
): Promise<ImportReport> {
  const categoryMap = readCategoryMap(options.categories);
  const sheet = readSheet(options.file);
  if (!options.apply) {
    return toReport(
      await buildPlan(prisma, options, sheet, categoryMap),
      false,
    );
  }
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${CATEGORIES_LOCK_KEY})`;
      const plan = await buildPlan(tx, options, sheet, categoryMap);
      await writePlan(tx, plan);
      return toReport(plan, true);
    },
    { maxWait: 30_000, timeout: 10 * 60_000 },
  );
}

// ---------------------------------------------------------------------------------------------
// Línea de comandos
// ---------------------------------------------------------------------------------------------

export const USAGE =
  'Uso: npm run db:import -- --file <CSV de la planilla> --categories <CSV de categorías> --user <usuario> [--skip <código>]... [--cash-only <código>]... [--apply]';

export function readArgs(argv: string[]): ImportOptions {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      options: {
        file: { type: 'string' },
        categories: { type: 'string' },
        user: { type: 'string' },
        skip: { type: 'string', multiple: true },
        'cash-only': { type: 'string', multiple: true },
        apply: { type: 'boolean' },
      },
    });
  } catch (error) {
    throw new ImportError((error as Error).message);
  }
  const { values } = parsed;
  const missing = (['file', 'categories', 'user'] as const).filter(
    (name) => !values[name]?.trim(),
  );
  if (missing.length > 0) {
    throw new ImportError(`Falta ${missing.map((m) => `--${m}`).join(', ')}`);
  }
  return {
    file: values.file!,
    categories: values.categories!,
    user: values.user!,
    skip: values.skip ?? [],
    cashOnly: values['cash-only'] ?? [],
    apply: values.apply ?? false,
  };
}

const number = (n: number) => n.toLocaleString('es-AR');

export function formatReport(report: ImportReport): string {
  const lines: string[] = [];
  lines.push(
    report.applied
      ? 'GUARDADO en la base.'
      : 'PRUEBA: no se guardó nada. Revisala con la jefa y, para guardar, agregá --apply.',
    '',
    `Prendas que entran: ${number(report.products)} (${number(report.units)} unidades), cada una en el talle "Sin talle".`,
    `Solo contado (${report.cashOnlyCodes.length}): ${report.cashOnlyCodes.join(', ') || 'ninguna'}`,
    `Categorías nuevas (${report.newCategories.length}): ${report.newCategories.join(', ') || 'ninguna'}`,
    '',
    `Proveedores (${report.suppliers.length}), para corregir en la planilla los repetidos mal escritos:`,
    ...report.suppliers.map(
      (s) =>
        `  ${s.name}: ${number(s.products)} ${s.products === 1 ? 'prenda' : 'prendas'}${s.isNew ? ' (nuevo)' : ''}`,
    ),
    '',
  );
  const byReason = new Map<string, number>();
  for (const s of report.skipped)
    byReason.set(s.reason, (byReason.get(s.reason) ?? 0) + 1);
  lines.push(`Filas que no entran (${number(report.skipped.length)}):`);
  for (const [reason, count] of byReason)
    lines.push(`  ${reason}: ${number(count)}`);
  for (const s of report.skipped) {
    lines.push(
      `  fila ${s.row} · ${s.code} · ${s.reason}${s.detail ? ` (${s.detail})` : ''}`,
    );
  }
  lines.push('', `Avisos (${number(report.warnings.length)}), entran igual:`);
  for (const w of report.warnings)
    lines.push(`  fila ${w.row} · ${w.code} · ${w.message}`);
  return lines.join('\n');
}

async function main() {
  await import('dotenv/config');
  let options: ImportOptions;
  try {
    options = readArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`Error: ${(error as Error).message}\n${USAGE}`);
    process.exitCode = 1;
    return;
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg(process.env.DATABASE_URL!),
  });
  try {
    console.log(formatReport(await runImport(prisma, options)));
  } catch (error) {
    if (!(error instanceof ImportError)) throw error;
    console.error(`Error: ${error.message}. No se guardó nada.`);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}

// Carga el archivo de la planilla vieja "ROPA STOCK" (HU-17, RF-16; contrato S4 §3.9 y §8 #22). Se corre
// una vez por hoja, desde la PC de jazmin:
//
//   npm run db:import-legacy -- --file <CSV de la hoja> --season <temporada> [--apply]
//
// Sin --apply no guarda nada: muestra qué haría. Con --apply guarda todo o nada, y se niega si esa
// temporada ya está cargada. No toca prendas ni stock.
//
// La hoja tiene nombres de clientas (RNF-13): solo se leen el artículo, las cantidades y el precio, y la
// salida nunca muestra el texto de otra celda. Los CSV reales no se commitean ni se usan en las pruebas.
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { PrismaPg } from '@prisma/adapter-pg';
import { LegacySeason, Prisma, PrismaClient } from '@prisma/client';
import {
  collapseSpaces,
  ImportError,
  parseAmount,
  readCsv,
  // @ts-expect-error TS5097: Node corre este archivo sin compilar y necesita la extensión real.
} from './import-planilla.ts';

/** Columnas de la izquierda, iguales en las dos hojas: "Ingresos de Productos". */
const HEADERS = ['ARTICULO', 'CANTIDAD EN STOCK', 'VENTA', 'PRECIO UNITARIO'];
/** Primera columna del bloque "Stock" (artículo y cantidad que quedó): M en una hoja, F en la otra. */
const STOCK_COLUMN: Record<LegacySeason, number> = {
  SHEET_2023_2026: 12,
  SUMMER_2022_2023: 5,
};
const STOCK_HEADERS = ['ARTICULO', 'CANTIDAD'];
const MAX_INT = 2_147_483_647;

export interface LegacyRow {
  sheetRow: number;
  article: string;
  received: number | null;
  sold: number | null;
  price: Prisma.Decimal | null;
  remaining: number | null;
}

export interface LegacyReport {
  season: LegacySeason;
  applied: boolean;
  rows: LegacyRow[];
  /** Códigos CB sin cantidades ni precio. */
  emptyCodes: number[];
  /** Filas con cantidades o precio, pero sin código CB (totales, artículos por nombre). */
  withoutCode: number[];
  /** Entran, con ese dato vacío. */
  warnings: { row: number; article: string; message: string }[];
}

export interface LegacyOptions {
  file: string;
  season: LegacySeason;
  apply: boolean;
}

/** Cantidad como está en la planilla: puede ser negativa. `null` = vacía; `undefined` = no se entiende. */
export function parseLegacyQuantity(raw: string): number | null | undefined {
  const text = raw.trim();
  if (text === '') return null;
  if (!/^-?\d+$/.test(text)) return undefined;
  const value = Number(text);
  return Math.abs(value) <= MAX_INT ? value : undefined;
}

const sameCode = (a: string, b: string) =>
  a.replace(/\s+/g, '').toUpperCase() === b.replace(/\s+/g, '').toUpperCase();

/** Lee la hoja y separa lo que entra de lo que no. */
export function readLegacySheet(
  path: string,
  season: LegacySeason,
): Omit<LegacyReport, 'applied'> {
  const records = readCsv(path, HEADERS[0], 'la planilla vieja');
  const stock = STOCK_COLUMN[season];
  const matches = (cells: string[], from: number, headers: string[]) =>
    headers.every(
      (h, i) => collapseSpaces(cells[from + i] ?? '').toUpperCase() === h,
    );
  const headerIndex = records.findIndex(
    (r) => matches(r, 0, HEADERS) && matches(r, stock, STOCK_HEADERS),
  );
  if (headerIndex < 0) {
    throw new ImportError(
      `La planilla vieja no tiene los encabezados de ${season}. Revisá que el CSV sea el de esa hoja`,
    );
  }

  const report: Omit<LegacyReport, 'applied'> = {
    season,
    rows: [],
    emptyCodes: [],
    withoutCode: [],
    warnings: [],
  };
  records.slice(headerIndex + 1).forEach((cells, i) => {
    const sheetRow = headerIndex + 2 + i;
    const cell = (column: number) => (cells[column] ?? '').trim();
    const article = collapseSpaces(cell(0));
    const hasData = [1, 2, 3].some((column) => cell(column) !== '');
    if (!/^CB\s*-?\s*\d/i.test(article)) {
      if (hasData) report.withoutCode.push(sheetRow);
      return;
    }
    if (!hasData) {
      report.emptyCodes.push(sheetRow);
      return;
    }

    // El aviso dice qué columna, no qué texto tenía (RNF-13).
    const orEmpty = <T>(value: T | undefined, name: string): T | null => {
      if (value !== undefined) return value;
      const message = `${name} no se entiende: queda vacío`;
      report.warnings.push({ row: sheetRow, article, message });
      return null;
    };
    const stockArticle = cell(stock);
    // Si el bloque "Stock" de la fila es de otro artículo, esa cantidad no es de este.
    const otherArticle =
      stockArticle !== '' && !sameCode(stockArticle, article);
    report.rows.push({
      sheetRow,
      article,
      received: orEmpty(parseLegacyQuantity(cell(1)), 'Ingresaron'),
      sold: orEmpty(parseLegacyQuantity(cell(2)), 'Vendidas'),
      price: orEmpty(parseAmount(cell(3)), 'Precio'),
      remaining: orEmpty(
        otherArticle ? undefined : parseLegacyQuantity(cell(stock + 1)),
        'Quedaron',
      ),
    });
  });
  if (report.rows.length === 0) {
    throw new ImportError(
      'La planilla vieja no tiene ninguna fila para cargar',
    );
  }
  return report;
}

export async function runLegacyImport(
  prisma: PrismaClient,
  options: LegacyOptions,
): Promise<LegacyReport> {
  const { season, apply } = options;
  const report = readLegacySheet(options.file, season);
  await prisma.$transaction(async (tx) => {
    if ((await tx.legacyStock.count({ where: { season } })) > 0) {
      throw new ImportError(`La temporada ${season} ya está cargada`);
    }
    // Dos cargas a la vez: la segunda choca con el único de (season, sheet_row) y no guarda nada.
    if (apply) {
      await tx.legacyStock.createMany({
        data: report.rows.map((row) => ({ season, ...row })),
      });
    }
  });
  return { ...report, applied: apply };
}

export const USAGE = `Uso: npm run db:import-legacy -- --file <CSV de la hoja> --season <${Object.values(LegacySeason).join(' | ')}> [--apply]`;

export function readLegacyArgs(argv: string[]): LegacyOptions {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        file: { type: 'string' },
        season: { type: 'string' },
        apply: { type: 'boolean' },
      },
    }));
  } catch (error) {
    throw new ImportError((error as Error).message);
  }
  if (!values.file?.trim()) throw new ImportError('Falta --file');
  const season = Object.values(LegacySeason).find((s) => s === values.season);
  if (!season) throw new ImportError('Falta --season, o no es una de las dos');
  return { file: values.file, season, apply: values.apply ?? false };
}

export function formatLegacyReport(report: LegacyReport): string {
  const list = (rows: number[]) => rows.join(', ') || 'ninguna';
  return [
    report.applied
      ? 'GUARDADO en la base.'
      : 'PRUEBA: no se guardó nada. Para guardar, agregá --apply.',
    '',
    `Temporada: ${report.season}`,
    `Filas que entran: ${report.rows.length}`,
    '',
    `Códigos sin cantidades ni precio, no entran (${report.emptyCodes.length}). Filas: ${list(report.emptyCodes)}`,
    `Filas con datos pero sin código CB, no entran (${report.withoutCode.length}). Filas: ${list(report.withoutCode)}`,
    '',
    `Avisos (${report.warnings.length}), entran igual:`,
    ...report.warnings.map(
      (w) => `  fila ${w.row} · ${w.article} · ${w.message}`,
    ),
  ].join('\n');
}

async function main() {
  await import('dotenv/config');
  let options: LegacyOptions;
  try {
    options = readLegacyArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`Error: ${(error as Error).message}\n${USAGE}`);
    process.exitCode = 1;
    return;
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg(process.env.DATABASE_URL!),
  });
  try {
    console.log(formatLegacyReport(await runLegacyImport(prisma, options)));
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

// Importa las deudas (cuentas) y señas vigentes del Drive (HU-24, RF-15; contrato S7 "Importar cuentas y
// señas"). Se corre desde la PC de jazmin, con un CSV armado con la plantilla `plantilla-cuentas.csv`:
//
//   npm run db:import-cuentas -- --file <CSV> --user <usuario de la jefa> [--apply]
//
// Sin --apply no guarda nada: muestra qué haría. Con --apply guarda todo en una transacción: o entra
// todo o nada. Cada fila tiene una clave (número de fila del Drive o, si no hay, clienta + fecha +
// total): si ya se importó, se saltea, así que se puede volver a correr.
//
// No toca el stock ni la caja: lo que se debía antes de la app no genera ventas ni movimientos. Una seña
// importada no tiene prendas vinculadas: al cancelarla, la app avisa que hay que revisar el stock.
//
// El CSV tiene datos reales: no se commitea ni se usa en las pruebas (usan uno ficticio).
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '@prisma/client';
import {
  collapseSpaces,
  ImportError,
  parseAmount,
  readCsv,
} from './import-planilla.ts';

/** Columnas de la plantilla, en este orden. */
export const HEADERS = [
  'CLIENTA',
  'TELEFONO',
  'TIPO',
  'FECHA',
  'DETALLE',
  'TOTAL',
  'ABONADO',
  'FILA_DRIVE',
];
const TYPES: Record<string, 'ACCOUNT' | 'RESERVATION'> = {
  CUENTA: 'ACCOUNT',
  DEUDA: 'ACCOUNT',
  SEÑA: 'RESERVATION',
  SENA: 'RESERVATION',
};

export interface CuentasOptions {
  file: string;
  user: string;
  apply: boolean;
}
export interface Row {
  row: number;
  key: string;
  name: string;
  phone: string | null;
  kind: 'ACCOUNT' | 'RESERVATION';
  date: string;
  description: string;
  total: Prisma.Decimal;
  paid: Prisma.Decimal;
}
export interface CuentasReport {
  applied: boolean;
  toImport: Row[];
  already: number;
  skipped: { row: number; reason: string }[];
  customersNew: number;
}

/** dd/mm/aaaa (o d/m/aa) a aaaa-mm-dd. `undefined` si no es una fecha válida. */
export function parseDate(raw: string): string | undefined {
  const m = raw.trim().match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/);
  if (!m) return undefined;
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const iso = `${year}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso)
    ? iso
    : undefined;
}

/** Lee el CSV y separa las filas que entran de las que no (con el motivo). */
export function readRows(path: string) {
  const rows = readCsv(path, HEADERS[0], 'el CSV de cuentas');
  const header = rows.findIndex(
    (r) => collapseSpaces(r[0] ?? '').toUpperCase() === HEADERS[0],
  );
  const cells = rows[header].map((c) => collapseSpaces(c).toUpperCase());
  const missing = HEADERS.filter((h, i) => cells[i] !== h);
  if (missing.length)
    throw new ImportError(
      `el CSV de cuentas tiene que tener las columnas ${HEADERS.join(', ')} en ese orden`,
    );
  const ok: Row[] = [];
  const skipped: { row: number; reason: string }[] = [];
  rows.slice(header + 1).forEach((r, i) => {
    const row = header + i + 2;
    const get = (n: number) => collapseSpaces(r[n] ?? '');
    if (r.every((c) => c.trim() === '')) return;
    const name = get(0);
    const kind = TYPES[get(2).toUpperCase()];
    const date = parseDate(get(3));
    const total = parseAmount(get(5));
    const paid = parseAmount(get(6)) ?? new Prisma.Decimal(0);
    const skip = (reason: string) => skipped.push({ row, reason });
    if (!name) return skip('falta la clienta');
    if (name.length > 100) return skip('la clienta tiene más de 100 letras');
    if (!kind) return skip('TIPO tiene que ser CUENTA o SEÑA');
    if (!date) return skip('la fecha no se entiende (dd/mm/aaaa)');
    if (!total || total.lte(0)) return skip('el total no se entiende');
    if (paid === undefined) return skip('lo abonado no se entiende');
    if (paid.gte(total)) return skip('ya está pagada: no se importa');
    const phone = get(1) || null;
    if (phone && phone.length > 40)
      return skip('el teléfono tiene más de 40 caracteres');
    const driveRow = get(7);
    ok.push({
      row,
      key:
        'drive:' +
        (driveRow
          ? 'fila-' + driveRow
          : [name.toLowerCase(), date, total.toFixed(2)].join('|')),
      name,
      phone,
      kind,
      date,
      description:
        get(4) || (kind === 'ACCOUNT' ? 'Deuda' : 'Seña') + ' del Drive',
      total,
      paid,
    });
  });
  return { ok, skipped };
}

export async function runImportCuentas(
  prisma: PrismaClient,
  options: CuentasOptions,
): Promise<CuentasReport> {
  const { ok, skipped } = readRows(options.file);
  const keys = new Set<string>();
  for (const r of ok) {
    if (keys.has(r.key))
      throw new ImportError(
        `la fila ${r.row} se repite (misma FILA_DRIVE o misma clienta, fecha y total)`,
      );
    keys.add(r.key);
  }
  return prisma.$transaction(
    async (tx) => {
      const user = await tx.user.findUnique({
        where: { username: options.user },
      });
      if (!user || user.role !== 'OWNER' || !user.active)
        throw new ImportError(
          `no hay una jefa activa con usuario ${options.user}`,
        );
      const existing = new Set(
        (
          await tx.reservation.findMany({
            where: { legacyKey: { in: [...keys] } },
            select: { legacyKey: true },
          })
        ).map((r) => r.legacyKey),
      );
      const toImport = ok.filter((r) => !existing.has(r.key));
      let customersNew = 0;
      if (options.apply) {
        const customers = new Map<string, number>();
        for (const r of toImport) {
          // Misma clienta = mismo nombre y mismo teléfono (o los dos sin teléfono).
          const id = r.name.toLowerCase() + '|' + (r.phone ?? '');
          let customerId = customers.get(id);
          if (!customerId) {
            const found = await tx.customer.findFirst({
              where: {
                name: { equals: r.name, mode: 'insensitive' },
                phone: r.phone,
              },
            });
            customerId =
              found?.id ??
              (
                await tx.customer.create({
                  data: { name: r.name, phone: r.phone },
                })
              ).id;
            if (!found) customersNew++;
            customers.set(id, customerId);
          }
          await tx.reservation.create({
            data: {
              customerId,
              kind: r.kind,
              total: r.total,
              paid: r.paid,
              description: r.description,
              // Mediodía en Argentina: la fecha del Drive no tiene hora.
              createdAt: new Date(`${r.date}T12:00:00-03:00`),
              createdById: user.id,
              legacyKey: r.key,
              legacyData: {
                row: r.row,
                payments: r.paid.gt(0)
                  ? `Abonado en el Drive: $ ${r.paid.toFixed(2)}`
                  : null,
              },
            },
          });
        }
      }
      return {
        applied: options.apply,
        toImport,
        already: ok.length - toImport.length,
        skipped,
        customersNew,
      };
    },
    { timeout: 60000 },
  );
}

export const USAGE =
  'Uso: npm run db:import-cuentas -- --file <CSV> --user <usuario de la jefa> [--apply]';

export function readArgs(argv: string[]): CuentasOptions {
  const { values } = parseArgs({
    args: argv,
    options: {
      file: { type: 'string' },
      user: { type: 'string' },
      apply: { type: 'boolean', default: false },
    },
  });
  if (!values.file || !values.user) throw new Error('faltan --file o --user');
  return { file: values.file, user: values.user, apply: values.apply ?? false };
}

export function formatReport(report: CuentasReport): string {
  const money = (d: Prisma.Decimal) => '$ ' + d.toFixed(2);
  const accounts = report.toImport.filter((r) => r.kind === 'ACCOUNT');
  const deposits = report.toImport.filter((r) => r.kind === 'RESERVATION');
  const debt = accounts.reduce(
    (acc, r) => acc.plus(r.total.minus(r.paid)),
    new Prisma.Decimal(0),
  );
  const lines = [
    report.applied
      ? 'Importación guardada.'
      : 'Prueba: no se guardó nada. Agregá --apply para guardar.',
    `Cuentas a importar: ${accounts.length} (deuda total ${money(debt)})`,
    `Señas a importar: ${deposits.length}`,
    `Ya importadas antes (se saltean): ${report.already}`,
  ];
  if (report.applied) lines.push(`Clientas nuevas: ${report.customersNew}`);
  lines.push(`Filas que no entran (${report.skipped.length}):`);
  for (const s of report.skipped) lines.push(`  fila ${s.row} · ${s.reason}`);
  return lines.join('\n');
}

async function main() {
  await import('dotenv/config');
  let options: CuentasOptions;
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
    console.log(formatReport(await runImportCuentas(prisma, options)));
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

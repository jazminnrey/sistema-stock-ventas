// Suma a la app lo viejo de la planilla "CB - BASE DATOS GENERAL" (HU-31), para consultarlo. Se corre desde la PC
// de jazmin, con la planilla bajada como Excel (.xlsx):
//
//   npm run db:import-excel -- --file <planilla.xlsx> --user <usuario de la jefa> [--unir "NOMBRE=NOMBRE"] [--sin "NOMBRE"] [--apply]
//
// Sin --apply no guarda nada: muestra qué haría. Con --apply guarda todo en una transacción: o entra todo o nada.
//
// SOLO AGREGA. No borra ni cambia ventas, stock, caja, clientas ni cuentas de la app:
//   - las ventas y los movimientos de caja (DETALLE) y CORDOBA van a tablas propias, de solo lectura;
//   - las cuentas y señas entran como registros importados, sin mover stock ni caja.
//
// Para dar marcha atrás, --quitar saca solo lo que entró con este comando (no hace falta volver a una copia de
// la base, que perdería las ventas nuevas). Una cuenta importada que ya tuvo un movimiento en la app se queda.
//
// La planilla tiene datos reales: no se commitea ni se usa en las pruebas (usan una ficticia).
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '@prisma/client';
// @ts-expect-error TS5097: Node corre este archivo sin compilar y necesita la extensión real.
import { ImportError } from './import-planilla.ts';
import {
  type Notice,
  type OldAccount,
  type OldSales,
  type OldTrial,
  plain,
  readAccounts,
  readSales,
  readTrials,
  similarNames,
  // @ts-expect-error TS5097: Node corre este archivo sin compilar y necesita la extensión real.
} from './planilla-vieja.ts';
// @ts-expect-error TS5097: Node corre este archivo sin compilar y necesita la extensión real.
import { readWorkbook, type Sheet } from './xlsx-reader.ts';

/** Marca de lo que entró con este comando, para poder sacarlo. */
const SOURCE = 'planilla-excel';
const MAX_NAME = 100;

export interface ExcelOptions {
  file: string;
  user: string;
  /** Nombre de la planilla → nombre con el que entra. */
  merge: [string, string][];
  /** Clientas (nombre) o cuentas sueltas ("HOJA:FILA") que no se cargan. */
  skip: string[];
  apply: boolean;
}
export interface ExcelReport {
  applied: boolean;
  sales: OldSales;
  trials: OldTrial[];
  accounts: OldAccount[];
  /** Cuentas ya importadas antes. */
  already: number;
  /** Abiertas que ya están cargadas a mano en la app: no entran, para no duplicar la deuda. */
  duplicated: OldAccount[];
  /** Las que se pidió no cargar con --sin. */
  leftOut: OldAccount[];
  repeated: Notice[];
  notices: Notice[];
  newCustomers: string[];
  similar: [string, string][];
}

function readBook(file: string): Sheet[] {
  let sheets: Sheet[];
  try {
    sheets = readWorkbook(readFileSync(file));
  } catch (error) {
    throw new ImportError(
      `no se pudo leer la planilla: ${(error as Error).message}`,
    );
  }
  const names = sheets.map((s) => plain(s.name));
  const missing = ['CUENTAS', 'CORDOBA', 'DETALLE'].filter(
    (required) => !names.some((name) => name.startsWith(required)),
  );
  if (missing.length)
    throw new ImportError(
      `no parece la planilla del local: faltan las hojas ${missing.join(', ')}`,
    );
  return sheets;
}

export async function runImportExcel(
  prisma: PrismaClient,
  options: ExcelOptions,
): Promise<ExcelReport> {
  const book = readBook(options.file);
  const named = (test: (name: string) => boolean) =>
    book.filter((s) => test(plain(s.name)));
  const sales = readSales(named((n) => n.startsWith('DETALLE')));
  const trials = readTrials(named((n) => n === 'CORDOBA')[0]);
  const read = readAccounts(named((n) => n === 'CUENTAS' || /^VANE /.test(n)));

  // Lo que la jefa pidió no cargar. Sus ventas y cobros de DETALLE entran igual: ya se cobraron.
  const leftOut: OldAccount[] = [];
  for (const target of options.skip) {
    const [, sheet, row] = /^(.+):(\d+)$/.exec(target) ?? [];
    const found = read.accounts.filter((a) =>
      row
        ? plain(a.sheet) === plain(sheet) && a.row === Number(row)
        : plain(a.name) === plain(target),
    );
    if (!found.length)
      throw new ImportError(`--sin: no hay ninguna cuenta de "${target}"`);
    leftOut.push(...found);
    read.accounts = read.accounts.filter((a) => !found.includes(a));
  }

  const merge = new Map(options.merge.map(([a, b]) => [plain(a), b]));
  const known = new Set(read.accounts.map((a) => plain(a.name)));
  for (const [from] of options.merge)
    if (!known.has(plain(from)))
      throw new ImportError(`--unir: no hay ninguna cuenta de "${from}"`);
  for (const a of read.accounts) a.name = merge.get(plain(a.name)) ?? a.name;
  const long = read.accounts.find((a) => a.name.length > MAX_NAME);
  if (long)
    throw new ImportError(
      `la clienta de la fila ${long.row} de ${long.sheet} tiene más de ${MAX_NAME} letras`,
    );

  return prisma.$transaction(
    async (tx) => {
      // Dos cargas a la vez: la segunda espera y después ve que ya está cargada.
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(3101)`;
      const user = await tx.user.findUnique({
        where: { username: options.user },
      });
      if (!user || user.role !== 'OWNER' || !user.active)
        throw new ImportError(
          `no hay una jefa activa con usuario ${options.user}`,
        );
      if ((await tx.legacySale.count()) + (await tx.legacyTrial.count()) > 0)
        throw new ImportError(
          'la planilla ya está cargada. Para cargar una más nueva, primero sacá la anterior con --quitar',
        );

      const existing = new Set(
        (
          await tx.reservation.findMany({
            where: { legacyKey: { in: read.accounts.map((a) => a.key) } },
            select: { legacyKey: true },
          })
        ).map((r) => r.legacyKey),
      );
      const customers = await tx.customer.findMany({
        orderBy: { id: 'asc' },
        include: {
          reservations: {
            where: { status: 'PENDING', legacyKey: null },
            select: { kind: true, total: true },
          },
        },
      });
      // La misma clienta es el mismo nombre, sin importar acentos ni mayúsculas. Con dos fichas iguales, la primera.
      const byName = new Map<string, (typeof customers)[number]>();
      for (const c of customers)
        if (!byName.has(plain(c.name))) byName.set(plain(c.name), c);

      const pending = read.accounts.filter((a) => !existing.has(a.key));
      // Cada cuenta de la app tapa una sola de la planilla: puede haber dos con el mismo total.
      const duplicated = pending.filter((a) => {
        const open = byName.get(plain(a.name))?.reservations ?? [];
        const same = open.findIndex(
          (r) => r.kind === a.kind && r.total.equals(a.total),
        );
        if (a.settled || same < 0) return false;
        open.splice(same, 1);
        return true;
      });
      const accounts = pending.filter((a) => !duplicated.includes(a));
      // Con varias formas de escribir el nombre, queda la primera.
      const created = new Map<string, string>();
      for (const { name } of accounts)
        if (!byName.has(plain(name)) && !created.has(plain(name)))
          created.set(plain(name), name);

      const report: ExcelReport = {
        applied: options.apply,
        sales,
        trials,
        accounts,
        already: existing.size,
        duplicated,
        leftOut,
        repeated: read.repeated,
        notices: [
          ...sales.notices,
          ...read.notices.filter(
            (n) => !leftOut.some((a) => a.sheet === n.sheet && a.row === n.row),
          ),
        ],
        newCustomers: [...created.values()],
        similar: similarNames([
          ...customers.map((c) => c.name),
          ...read.accounts.map((a) => a.name),
        ]),
      };
      if (!options.apply) return report;

      await saveSales(tx, sales);
      await tx.legacyTrial.createMany({
        data: trials.map((t) => ({
          ...t,
          date: t.date && new Date(`${t.date}T00:00:00Z`),
        })),
      });

      const added = await tx.customer.createManyAndReturn({
        data: [...created.values()].map((name) => ({ name })),
      });
      const ids = new Map([...byName].map(([name, c]) => [name, c.id]));
      for (const c of added) ids.set(plain(c.name), c.id);
      await tx.reservation.createMany({
        data: accounts.map((a) => ({
          customerId: ids.get(plain(a.name))!,
          kind: a.kind,
          status: a.settled ? 'PAID' : 'PENDING',
          total: a.total,
          paid: a.paid,
          description: a.description,
          createdAt: a.createdAt,
          createdById: user.id,
          legacyKey: a.key,
          legacyData: {
            source: SOURCE,
            sheet: a.sheet,
            row: a.row,
            payments: a.history,
            // Para que --quitar no borre una ficha que ya estaba.
            newCustomer: created.has(plain(a.name)),
          },
        })),
      });
      return report;
    },
    { timeout: 120_000, maxWait: 20_000 },
  );
}

async function saveSales(
  tx: Prisma.TransactionClient,
  { sales, cashMovements }: OldSales,
) {
  const place = (s: { sheet: string; sheetRow: number }) =>
    `${s.sheet}!${s.sheetRow}`;
  const saved = await tx.legacySale.createManyAndReturn({
    data: sales.map(({ payments: _payments, date, ...sale }) => ({
      ...sale,
      date: new Date(`${date}T00:00:00Z`),
    })),
    select: { id: true, sheet: true, sheetRow: true },
  });
  const ids = new Map(saved.map((s) => [place(s), s.id]));
  await tx.legacyCashMovement.createMany({
    data: cashMovements.map((m) => ({
      ...m,
      date: new Date(`${m.date}T00:00:00Z`),
    })),
  });
  await tx.legacySalePayment.createMany({
    data: sales.flatMap((s) =>
      s.payments.map((p) => ({ ...p, saleId: ids.get(place(s))! })),
    ),
  });
}

export interface RemoveReport {
  applied: boolean;
  sales: number;
  trials: number;
  cashMovements: number;
  accounts: number;
  customers: number;
  /** Importadas que ya tuvieron un movimiento en la app: no se tocan. */
  kept: { id: number; customer: string }[];
}

/** Saca solo lo que cargó `runImportExcel`. Lo que se hizo en la app queda como está. */
export async function runRemoveExcel(
  prisma: PrismaClient,
  options: { apply: boolean },
): Promise<RemoveReport> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(3101)`;
      const imported = await tx.reservation.findMany({
        where: { legacyData: { path: ['source'], equals: SOURCE } },
        include: {
          customer: { select: { id: true, name: true } },
          credit: { select: { id: true } },
          _count: { select: { payments: true, movements: true, items: true } },
        },
      });
      const touched = (r: (typeof imported)[number]) =>
        r._count.payments + r._count.movements + r._count.items > 0 ||
        r.credit !== null ||
        r.saleId !== null ||
        r.deliveredAt !== null ||
        r.status === 'CANCELLED';
      const remove = imported.filter((r) => !touched(r));
      const removeIds = remove.map((r) => r.id);
      const candidates = [
        ...new Set(
          remove
            .filter(
              (r) => (r.legacyData as Prisma.JsonObject).newCustomer === true,
            )
            .map((r) => r.customerId),
        ),
      ];
      // Una clienta creada por la carga se va solo si no le queda nada y nadie le completó la ficha.
      const customers = await tx.customer.findMany({
        where: {
          id: { in: candidates },
          phone: null,
          cashPrice: false,
          reservations: { none: { id: { notIn: removeIds } } },
        },
        select: { id: true },
      });
      const report: RemoveReport = {
        applied: options.apply,
        sales: await tx.legacySale.count(),
        trials: await tx.legacyTrial.count(),
        cashMovements: await tx.legacyCashMovement.count(),
        accounts: remove.length,
        customers: customers.length,
        kept: imported
          .filter(touched)
          .map((r) => ({ id: r.id, customer: r.customer.name })),
      };
      if (!options.apply) return report;
      await tx.legacySale.deleteMany();
      await tx.legacyTrial.deleteMany();
      await tx.legacyCashMovement.deleteMany();
      // Si justo entra un pago de una de estas, la clave foránea corta todo y no se saca nada.
      await tx.reservation.deleteMany({ where: { id: { in: removeIds } } });
      await tx.customer.deleteMany({
        where: { id: { in: customers.map((c) => c.id) } },
      });
      return report;
    },
    { timeout: 120_000, maxWait: 20_000 },
  );
}

// ---------------------------------------------------------------------------------------------
// Línea de comandos
// ---------------------------------------------------------------------------------------------

export const USAGE = `Uso:
  npm run db:import-excel -- --file <planilla.xlsx> --user <usuario de la jefa> [--unir "NOMBRE=NOMBRE"] [--sin "NOMBRE"] [--apply]
  npm run db:import-excel -- --quitar [--apply]`;

export function readExcelArgs(
  argv: string[],
): ({ remove: false } & ExcelOptions) | { remove: true; apply: boolean } {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        file: { type: 'string' },
        user: { type: 'string' },
        unir: { type: 'string', multiple: true },
        sin: { type: 'string', multiple: true },
        quitar: { type: 'boolean' },
        apply: { type: 'boolean' },
      },
    }));
  } catch (error) {
    throw new ImportError((error as Error).message);
  }
  const apply = values.apply ?? false;
  if (values.quitar) {
    if (values.file || values.user || values.unir || values.sin)
      throw new ImportError('--quitar va solo, o con --apply');
    return { remove: true, apply };
  }
  if (!values.file?.trim() || !values.user?.trim())
    throw new ImportError('faltan --file o --user');
  const merge = (values.unir ?? []).map((pair): [string, string] => {
    const names = pair.split('=').map((n) => n.trim());
    if (names.length !== 2 || !names[0] || !names[1])
      throw new ImportError(
        '--unir se escribe "NOMBRE DE LA PLANILLA=NOMBRE QUE QUEDA"',
      );
    return [names[0], names[1]];
  });
  const skip = (values.sin ?? []).map((name) => name.trim());
  if (skip.includes(''))
    throw new ImportError(
      '--sin se escribe "NOMBRE", o "HOJA:FILA" para una sola cuenta',
    );
  return {
    remove: false,
    file: values.file,
    user: values.user,
    merge,
    skip,
    apply,
  };
}

const pesos = (value: number) => `$ ${value.toLocaleString('es-AR')}`;
const debt = (accounts: OldAccount[]) =>
  pesos(accounts.reduce((acc, a) => acc + a.total - a.paid, 0));
const day = (iso: string) => iso.split('-').reverse().join('/');

export function formatExcelReport(r: ExcelReport): string {
  const open = r.accounts.filter((a) => !a.settled);
  const accounts = open.filter((a) => a.kind === 'ACCOUNT');
  const deposits = open.filter((a) => a.kind === 'RESERVATION');
  const dates = r.sales.sales.map((s) => s.date).sort();
  const list = (title: string, items: string[]) =>
    items.length ? ['', `${title}:`, ...items.map((i) => `  ${i}`)] : [];
  const notices = (items: Notice[]) =>
    items.map((n) => `${n.sheet}, fila ${n.row}: ${n.message}`);
  return [
    r.applied
      ? 'GUARDADO en la base. Lo que ya estaba en la app no se tocó.'
      : 'PRUEBA: no se guardó nada. Para guardar, agregá --apply.',
    '',
    `Ventas y cobros viejos: ${r.sales.sales.length}` +
      (dates.length ? `, del ${day(dates[0])} al ${day(dates.at(-1)!)}` : ''),
    `  Cobrado: ${pesos(r.sales.sales.reduce((acc, s) => acc + s.collected, 0))}`,
    `  Movimientos de caja: ${r.sales.cashMovements.length}`,
    `  Días con el mismo total que la planilla: ${r.sales.days - r.sales.mismatches.length} de ${r.sales.days}`,
    ...r.sales.mismatches.map(
      (m) =>
        `    ${day(m.date)}: la planilla dice ${pesos(m.sheet)} y sus líneas suman ${pesos(m.loaded)}`,
    ),
    '',
    `Prendas de Córdoba: ${r.trials.length} (siguen a prueba: ${r.trials.filter((t) => t.status === 'ON_TRIAL').length})`,
    '',
    `Cuentas y señas: ${r.accounts.length}`,
    `  Cuentas con deuda: ${accounts.length}, deben ${debt(accounts)}`,
    `  Señas abiertas: ${deposits.length}, falta cobrar ${debt(deposits)}`,
    `  Saldadas: ${r.accounts.length - open.length}`,
    `  Importadas antes (se saltean): ${r.already}`,
    `  Clientas nuevas: ${r.newCustomers.length}`,
    ...list(
      'NO entran porque la app ya tiene esa cuenta abierta (misma clienta y total)',
      r.duplicated.map(
        (a) => `${a.sheet}, fila ${a.row}: ${a.name}, ${pesos(a.total)}`,
      ),
    ),
    ...list(
      'NO entran porque se pidió con --sin',
      r.leftOut.map(
        (a) =>
          `${a.sheet}, fila ${a.row}: ${a.name}, ${pesos(a.total)}` +
          (a.settled
            ? ', saldada'
            : `, figura debiendo ${pesos(a.total - a.paid)}`),
      ),
    ),
    ...list('Repetidas en otra hoja (vale CUENTAS)', notices(r.repeated)),
    ...list(
      '¿Son la misma clienta? Si lo son, agregá --unir "UNA=OTRA"',
      r.similar.map(([a, b]) => `${a} / ${b}`),
    ),
    ...list('Avisos', notices(r.notices)),
  ].join('\n');
}

export function formatRemoveReport(r: RemoveReport): string {
  return [
    r.applied
      ? 'LISTO: se sacó lo importado. Lo cargado en la app no se tocó.'
      : 'PRUEBA: no se sacó nada. Para sacarlo, agregá --apply.',
    `Ventas y cobros viejos: ${r.sales}`,
    `Prendas de Córdoba: ${r.trials}`,
    `Movimientos de caja: ${r.cashMovements}`,
    `Cuentas y señas: ${r.accounts}`,
    `Clientas creadas por la carga: ${r.customers}`,
    ...(r.kept.length
      ? [
          `Se quedan ${r.kept.length}, porque ya tienen movimientos en la app:`,
          ...r.kept.map((k) => `  #${k.id} ${k.customer}`),
        ]
      : []),
  ].join('\n');
}

async function main() {
  await import('dotenv/config');
  let options: ReturnType<typeof readExcelArgs>;
  try {
    options = readExcelArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`Error: ${(error as Error).message}\n${USAGE}`);
    process.exitCode = 1;
    return;
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg(process.env.DATABASE_URL!),
  });
  try {
    console.log(
      options.remove
        ? formatRemoveReport(await runRemoveExcel(prisma, options))
        : formatExcelReport(await runImportExcel(prisma, options)),
    );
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

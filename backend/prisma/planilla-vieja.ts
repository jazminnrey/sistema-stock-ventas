// Cómo se lee cada hoja de la planilla "CB - BASE DATOS GENERAL" (HU-31): ventas (DETALLE), CORDOBA y cuentas.
// Son funciones sin base de datos; la carga está en `import-excel.ts`.
import type { LegacySaleKind, LegacyTrialStatus } from '@prisma/client';
// @ts-expect-error TS5097: Node corre este archivo sin compilar y necesita la extensión real.
import { EMPTY, type Cell, type Sheet, type SheetRow } from './xlsx-reader.ts';

export type OldMethod = 'CASH' | 'DEBIT' | 'CREDIT' | 'TRANSFER' | 'QR';

export interface OldSale {
  sheet: string;
  sheetRow: number;
  /** aaaa-mm-dd */
  date: string;
  seller: string;
  kind: LegacySaleKind;
  code: string | null;
  description: string;
  quantity: number | null;
  amount: number;
  collected: number;
  note: string | null;
  payments: { method: OldMethod | null; amount: number }[];
}
export interface OldCashMovement {
  sheet: string;
  sheetRow: number;
  date: string;
  seller: string;
  description: string;
  amount: number;
}
export interface OldTrial {
  sheetRow: number;
  date: string | null;
  seller: string;
  code: string;
  description: string;
  quantity: string;
  price: number | null;
  customer: string;
  observation: string;
  status: LegacyTrialStatus;
}
export interface OldAccount {
  /** Evita cargarla dos veces. Las de CUENTAS usan la misma clave que `db:import-cuentas`. */
  key: string;
  sheet: string;
  row: number;
  name: string;
  kind: 'ACCOUNT' | 'RESERVATION';
  createdAt: Date;
  description: string;
  total: number;
  paid: number;
  settled: boolean;
  /** Los pagos y las notas, tal cual están en la planilla. */
  history: string | null;
}
export interface Notice {
  sheet: string;
  row: number;
  message: string;
}

/** Sin acentos, en mayúsculas y con un solo espacio. */
export const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
const clean = (text: string) => text.replace(/\s+/g, ' ').trim();
const cents = (value: number) => Math.round(value * 100) / 100;
const cell = (row: SheetRow, column: number): Cell =>
  row.cells[column] ?? EMPTY;
const text = (row: SheetRow, column: number) => clean(cell(row, column).text);
const numberOf = (row: SheetRow, column: number): number | null => {
  const { value } = cell(row, column);
  if (typeof value === 'number') return cents(value);
  // Algunas cantidades están escritas como texto.
  return typeof value === 'string' && /^\s*\d+([.,]\d+)?\s*$/.test(value)
    ? cents(Number(value.replace(',', '.')))
    : null;
};
const dayOf = (value: Cell['value']) =>
  value instanceof Date ? value.toISOString().slice(0, 10) : null;
/** "ANGY" y "angy" son la misma. No se adivina quién es "GI". */
const sellerName = (raw: string) =>
  clean(raw)
    .toLowerCase()
    .replace(/(^|\s)\S/g, (c) => c.toUpperCase());

// ---------------------------------------------------------------------------------------------
// DETALLE: un bloque por día, con su título "📅 01-12-2026", las líneas y los totales
// ---------------------------------------------------------------------------------------------

const METHOD_WORDS: [RegExp, OldMethod][] = [
  [/^DEB/, 'DEBIT'],
  [/^TRAN/, 'TRANSFER'],
  [/^QR$/, 'QR'],
  [/^EF/, 'CASH'],
  [/^(CRED|TARJ|NARANJA|VISA|CORDOBESA)/, 'CREDIT'],
];
const methodOf = (word: string) =>
  METHOD_WORDS.find(([pattern]) => pattern.test(plain(word)))?.[1] ?? null;
/** El medio que nombra una nota. Si nombra varios, el primero de la lista de arriba. */
function methodInNote(note: string): OldMethod | null {
  const words = plain(note).split(/[^A-Z]+/);
  return (
    METHOD_WORDS.find(([p]) => words.some((word) => p.test(word)))?.[1] ?? null
  );
}

/**
 * Pago mixto escrito en la nota: "13.000 efectivo/ 1000 transf", "20000 EN EFECTIVO/ RESTO CON QR". Solo si son
 * dos medios y suman justo el importe; si no, `null`.
 */
export function splitFromNote(note: string, amount: number) {
  const parts: { method: OldMethod; amount: number }[] = [];
  const upper = plain(note);
  for (const m of upper.matchAll(/(\d[\d.]*)\s*(?:EN\s+|CON\s+)?([A-Z]+)/g)) {
    const method = methodOf(m[2]);
    if (method)
      parts.push({ method, amount: Number(m[1].replaceAll('.', '')) });
  }
  const rest = /RESTO\s+(?:EN\s+|CON\s+)?([A-Z]+)/.exec(upper);
  const restMethod = rest && methodOf(rest[1]);
  const sum = () => parts.reduce((acc, p) => acc + p.amount, 0);
  if (restMethod) parts.push({ method: restMethod, amount: amount - sum() });
  return parts.length === 2 &&
    parts[0].method !== parts[1].method &&
    parts.every((p) => p.amount > 0) &&
    cents(sum()) === amount
    ? parts
    : null;
}

interface DayBlock {
  title: string;
  /** "TOTAL DEL DÍA (sin CAJA)" de la planilla. */
  total: number;
  lines: SheetRow[];
}

export interface OldSales {
  sales: OldSale[];
  /** Movimientos de efectivo: no son ventas, van al historial de caja. */
  cashMovements: OldCashMovement[];
  notices: Notice[];
  /** Días cuyo total no es el que decía la planilla. */
  mismatches: { date: string; sheet: number; loaded: number }[];
  days: number;
}

export function readSales(sheets: Sheet[]): OldSales {
  const blocks: (DayBlock & { sheet: string })[] = [];
  const notices: Notice[] = [];
  for (const sheet of sheets) {
    let block: (DayBlock & { sheet: string }) | undefined;
    for (const row of sheet.rows) {
      const first = text(row, 0);
      const title = /(\d{2})-(\d{2})-(\d{4})/.exec(first);
      if (first.startsWith('📅') && title) {
        block = {
          sheet: sheet.name,
          title: `${title[3]}-${title[2]}-${title[1]}`,
          total: 0,
          lines: [],
        };
        blocks.push(block);
      } else if (plain(first).startsWith('TOTAL DEL DIA')) {
        if (block) block.total = numberOf(row, 6) ?? 0;
      } else if (cell(row, 1).value instanceof Date) {
        if (block) block.lines.push(row);
        else
          notices.push({
            sheet: sheet.name,
            row: row.number,
            message: 'línea sin el título del día: no entra',
          });
      }
    }
  }

  const titles = new Set(blocks.map((b) => b.title));
  const sales: OldSale[] = [];
  const totals = new Map<string, { sheet: number; loaded: number }>();
  const cashMovements: OldCashMovement[] = [];
  for (const block of blocks) {
    const date = blockDate(block, titles);
    const total = totals.get(date) ?? { sheet: 0, loaded: 0 };
    totals.set(date, total);
    total.sheet += block.total;
    for (const row of block.lines) {
      const sale = readSaleLine(block.sheet, row, date);
      if (sale === 'cash')
        cashMovements.push({
          sheet: block.sheet,
          sheetRow: row.number,
          date,
          seller: sellerName(text(row, 0)),
          description: text(row, 3).replace(/^MOVIMIENTO EFECTIVO - /i, ''),
          amount: numberOf(row, 6) ?? 0,
        });
      else if (typeof sale === 'string')
        notices.push({ sheet: block.sheet, row: row.number, message: sale });
      else {
        sales.push(sale);
        total.loaded += sale.collected;
      }
    }
  }
  const days = [...totals].filter(([, t]) => t.sheet !== 0 || t.loaded !== 0);
  return {
    sales,
    cashMovements,
    notices,
    days: days.length,
    mismatches: days
      .filter(([, t]) => Math.abs(t.sheet - t.loaded) > 1)
      .map(([date, t]) => ({
        date,
        sheet: cents(t.sheet),
        loaded: cents(t.loaded),
      }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  };
}

/**
 * Manda el título del bloque: la columna FECHA quedaba en el día anterior si nadie la cambiaba (se comprobó
 * contra los horarios de CUENTAS). Si todas las líneas dicen otro día, vale ese cuando el título cae domingo
 * (el local no abre) o cuando ese día no tiene ningún bloque propio.
 */
function blockDate(block: DayBlock, titles: Set<string>): string {
  const dates = new Set(block.lines.map((r) => dayOf(cell(r, 1).value)));
  const [only] = dates;
  if (dates.size !== 1 || !only || only === block.title) return block.title;
  const sunday = new Date(`${block.title}T00:00:00Z`).getUTCDay() === 0;
  return sunday || !titles.has(only) ? only : block.title;
}

/** Una línea de DETALLE; `cash` si es un movimiento de caja, o el motivo si no se entiende. */
function readSaleLine(
  sheet: string,
  row: SheetRow,
  date: string,
): OldSale | string {
  const code = text(row, 2);
  const description = text(row, 3);
  const quantity = numberOf(row, 4);
  const subtotal = numberOf(row, 6) ?? 0;
  const medium = plain(text(row, 7));
  const note = text(row, 8);
  const extra = text(row, 9);
  const upper = plain(description);
  const exchange = /\bCAMBIO\b/.test(upper) || upper.startsWith('PAGA DIF');

  let kind: LegacySaleKind;
  let method = methodOf(medium);
  if (medium === 'CAJA') {
    // Una diferencia de cambio cargada como caja, con el medio al lado.
    method = methodOf(extra);
    if (!exchange || !/DIFERENCIA/.test(upper) || !method) return 'cash';
    kind = 'EXCHANGE_DIFFERENCE';
  } else if (code) {
    kind =
      medium === 'A CUENTA'
        ? 'ACCOUNT'
        : medium === 'SENA'
          ? 'DEPOSIT'
          : 'SALE';
  } else if (
    upper.startsWith('PAGO CUENTA') ||
    /PAGO PARTE CUENTA/.test(plain(note))
  )
    kind = 'ACCOUNT_PAYMENT';
  else if (exchange) kind = 'EXCHANGE_DIFFERENCE';
  else return 'no se entiende qué es: no entra';

  // A cuenta o con seña: ese día no entró plata por esa línea. Los pagos tienen su propia línea.
  const pending = kind === 'ACCOUNT' || kind === 'DEPOSIT';
  const amount = pending
    ? cents((numberOf(row, 5) ?? 0) * (quantity ?? 1))
    : subtotal;
  // "PROMO" es el precio, no el medio: si la nota no lo dice, queda sin dato.
  if (medium === 'TRANSFERENCIA' && /DEBITO/.test(plain(note)))
    method = 'DEBIT';
  const payments =
    pending || subtotal === 0
      ? []
      : (splitFromNote(note, subtotal) ?? [
          { method: method ?? methodInNote(note), amount: subtotal },
        ]);
  return {
    sheet,
    sheetRow: row.number,
    date,
    seller: sellerName(text(row, 0)),
    kind,
    code: code || null,
    description,
    quantity: quantity === null ? null : Math.round(quantity),
    amount,
    collected: pending ? 0 : subtotal,
    note:
      [medium === 'PROMO' && 'PROMO', note, medium !== 'CAJA' && extra]
        .filter(Boolean)
        .join(' · ') || null,
    payments,
  };
}

// ---------------------------------------------------------------------------------------------
// CORDOBA
// ---------------------------------------------------------------------------------------------

/**
 * Cómo terminó la prenda. Manda el texto, no el color: en la planilla el rojo es "cerrado" (pagó, volvió o pasó
 * a cuenta). El color solo separa las que nadie aclaró: sin color ni texto, sigue afuera.
 */
export function trialStatus(
  customer: string,
  description: string,
  observation: string,
  colored: boolean,
): LegacyTrialStatus {
  const all = plain(`${customer} | ${description} | ${observation}`);
  const who = plain(customer);
  if (/\bCAMBIO\b|\bVALE\b/.test(all) || /\bGIFT? CARD|^PREMIO$/.test(who))
    return 'EXCHANGE';
  if (/\bVUELV|\bVUELT|\bVOLVIO|\bDEVUEL|NO LA QUIERE/.test(all))
    return 'RETURNED';
  const said = plain(observation);
  if (/MITAD/.test(said)) return 'UNCLEAR';
  if (/\bPAG/.test(said.replace(/NO PAGAD[OA]/g, ''))) return 'PAID';
  if (/\bPASA(DO)? ?A? ?CUEN/.test(said)) return 'ACCOUNT';
  return !said && !colored && who ? 'ON_TRIAL' : 'UNCLEAR';
}

export function readTrials(sheet: Sheet): OldTrial[] {
  const header = sheet.rows.findIndex(
    (r) => plain(text(r, 0)) === 'VENDEDORA' && plain(text(r, 2)) === 'CODIGO',
  );
  return sheet.rows
    .slice(header + 1)
    .filter((row) => text(row, 2) || text(row, 3))
    .map((row) => {
      let customer = text(row, 8);
      let notes = [9, 10, 11].map((column) => text(row, column));
      // Una fila tiene la clienta y la observación corridas una columna.
      if (!customer && notes[0] && notes[1]) [customer, ...notes] = notes;
      // Al lado del precio a veces anotaron algo: "15000 PROMO", "-8600 15/9".
      const beside = [6, 7].filter(
        (column) => typeof cell(row, column).value === 'string',
      );
      notes = [...beside.map((column) => text(row, column)), ...notes];
      const observation = notes.filter(Boolean).join(' · ');
      const description = text(row, 3);
      return {
        sheetRow: row.number,
        date: dayOf(cell(row, 1).value),
        seller: sellerName(text(row, 0)),
        code: text(row, 2),
        description,
        quantity: text(row, 4),
        price: numberOf(row, 5),
        customer,
        observation,
        status: trialStatus(
          customer,
          description,
          notes.slice(beside.length).filter(Boolean).join(' · '),
          cell(row, 0).fill !== null,
        ),
      };
    });
}

// ---------------------------------------------------------------------------------------------
// CUENTAS y las hojas propias de una clienta (VANE EPEC, VANE 911)
// ---------------------------------------------------------------------------------------------

/** Las 3 horas de Argentina: la planilla guarda la hora del local. */
const toUtc = (date: Date) => new Date(date.getTime() + 3 * 3_600_000);

export function readAccounts(sheets: Sheet[]): {
  accounts: OldAccount[];
  /** Filas de las hojas propias que ya están en CUENTAS: vale CUENTAS, que es la que se siguió usando. */
  repeated: Notice[];
  notices: Notice[];
} {
  const accounts: OldAccount[] = [];
  const repeated: Notice[] = [];
  const notices: Notice[] = [];
  const main = sheets.find((s) => plain(s.name) === 'CUENTAS');
  const opened = new Set<number>();

  for (const row of main?.rows ?? []) {
    const total = numberOf(row, 5);
    if (total === null) continue;
    const date = cell(row, 1).value;
    if (!(date instanceof Date) || !text(row, 2) || total <= 0) {
      notices.push({
        sheet: main!.name,
        row: row.number,
        message: 'le falta la fecha, la clienta o el total: no entra',
      });
      continue;
    }
    opened.add(date.getTime());
    const type = plain(text(row, 3));
    // Una fila tiene el detalle en la columna del tipo.
    const known = type === 'A CUENTA' || type === 'SENA';
    accounts.push(
      account(main!.name, row, {
        key: `drive:fila-${row.number}`,
        name: text(row, 2),
        kind: type === 'SENA' ? 'RESERVATION' : 'ACCOUNT',
        date,
        description: known ? cell(row, 4).text : cell(row, 3).text,
        total,
        balance: numberOf(row, 6) ?? 0,
        paid: numberOf(row, 7) ?? 0,
        state: text(row, 8),
        history: [11, 13, 14, 15].map((c) => cell(row, c).text.trim()),
      }),
    );
  }

  for (const sheet of sheets.filter((s) => s !== main)) {
    for (const row of sheet.rows) {
      const total = numberOf(row, 3);
      if (total === null) continue;
      const date = cell(row, 0).value;
      const name = text(row, 1);
      if (date instanceof Date && opened.has(date.getTime())) {
        repeated.push({
          sheet: sheet.name,
          row: row.number,
          message: 'ya está en CUENTAS',
        });
        continue;
      }
      if (!name || total <= 0) {
        notices.push({
          sheet: sheet.name,
          row: row.number,
          message: 'le falta la clienta o el total: no entra',
        });
        continue;
      }
      // Sin fecha, la de la fila de arriba: las hojas van por fecha.
      const above = sheet.rows
        .filter((r) => r.number < row.number)
        .map((r) => cell(r, 0).value)
        .findLast((v) => v instanceof Date);
      const when = date instanceof Date ? date : above;
      if (!when) {
        notices.push({
          sheet: sheet.name,
          row: row.number,
          message: 'no tiene fecha: no entra',
        });
        continue;
      }
      if (!(date instanceof Date))
        notices.push({
          sheet: sheet.name,
          row: row.number,
          message: 'no tiene fecha: entra con la de la fila de arriba',
        });
      const label = date instanceof Date ? '' : text(row, 0);
      accounts.push(
        account(sheet.name, row, {
          key: `drive:${plain(sheet.name).toLowerCase().replaceAll(' ', '-')}-${row.number}`,
          name,
          kind: 'ACCOUNT',
          date: when,
          description: [label, cell(row, 2).text].filter(Boolean).join(' '),
          total,
          balance: numberOf(row, 4) ?? 0,
          paid: numberOf(row, 5) ?? 0,
          state: text(row, 6),
          history: [8].map((c) => cell(row, c).text.trim()),
        }),
      );
    }
  }
  return { accounts, repeated, notices };
}

function account(
  sheet: string,
  row: SheetRow,
  data: Pick<OldAccount, 'key' | 'name' | 'kind' | 'description' | 'total'> & {
    date: Date;
    balance: number;
    paid: number;
    state: string;
    history: string[];
  },
): OldAccount {
  const { date, balance, state, history, ...rest } = data;
  const settled = plain(state) === 'SALDADA' || balance <= 0;
  return {
    ...rest,
    sheet,
    row: row.number,
    createdAt: toUtc(date),
    description:
      clean(rest.description) ||
      (rest.kind === 'ACCOUNT' ? 'Cuenta' : 'Seña') + ' de la planilla',
    // La deuda es TOTAL − ABONADO: si la planilla dice otro saldo, vale el saldo.
    paid: settled ? rest.paid : cents(rest.total - balance),
    settled,
    history: history.filter(Boolean).join('\n') || null,
  };
}

/** Pares de nombres que parecen la misma clienta, para preguntar. No se juntan solos. */
export function similarNames(names: string[]): [string, string][] {
  const unique = [...new Map(names.map((n) => [plain(n), n])).entries()];
  const pairs: [string, string][] = [];
  unique.forEach(([a, nameA], i) => {
    for (const [b, nameB] of unique.slice(i + 1)) {
      const words = (s: string) => s.split(' ').sort().join(' ');
      if (words(a) === words(b) || distance(a, b) <= 2)
        pairs.push([nameA, nameB]);
    }
  });
  return pairs;
}

function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2 || Math.min(a.length, b.length) < 8)
    return 99;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++)
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    previous = current;
  }
  return previous[b.length];
}

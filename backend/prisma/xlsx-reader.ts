// Lector mínimo de `.xlsx` para la carga de la planilla (HU-31): todas las hojas, con el texto de cada celda
// como se ve en la planilla, su valor y su color de fondo. Sin dependencias: el `.xlsx` es un zip con XML.
import { inflateRawSync } from 'node:zlib';

export interface Cell {
  /** Como se lee en la planilla: "23/12/2026", "$ 12.150", "1,5". */
  text: string;
  /** Las fechas van como hora de reloj en UTC: Excel no tiene zona horaria. */
  value: string | number | Date | null;
  /** Color de fondo ARGB; `null` = sin color. */
  fill: string | null;
}
export interface SheetRow {
  number: number;
  cells: Cell[];
}
export interface Sheet {
  name: string;
  /** Solo las filas con algún dato. */
  rows: SheetRow[];
}

export const EMPTY: Cell = { text: '', value: null, fill: null };
const DAY_MS = 86_400_000;
/** Día 0 de Excel (30/12/1899). */
const EPOCH = Date.UTC(1899, 11, 30);

/** Archivos de un zip por nombre. Lee el directorio central, que siempre tiene los tamaños. */
export function unzip(zip: Buffer): Map<string, () => string> {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) throw new Error('el archivo no es un .xlsx');
  const files = new Map<string, () => string>();
  let at = zip.readUInt32LE(end + 16);
  for (let n = zip.readUInt16LE(end + 10); n > 0; n--) {
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    files.set(name, () => {
      const start =
        local +
        30 +
        zip.readUInt16LE(local + 26) +
        zip.readUInt16LE(local + 28);
      const data = zip.subarray(start, start + size);
      return (method === 8 ? inflateRawSync(data) : data).toString('utf8');
    });
    at +=
      46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return files;
}

const ENTITIES: Record<string, string> = {
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  amp: '&',
};
const decode = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e: string) =>
    e[0] === '#'
      ? String.fromCodePoint(
          /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1)),
        )
      : (ENTITIES[e] ?? all),
  );
const attr = (tag: string, name: string) => {
  const m = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag);
  return m ? decode(m[1]) : undefined;
};
/** Todo el texto de un `<si>` o `<is>`, también el que viene en pedazos con distinto formato. */
const richText = (xml: string) =>
  [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
    .map((m) => decode(m[1]))
    .join('');
const block = (xml: string, tag: string) =>
  new RegExp(`<${tag}[ >][\\s\\S]*?</${tag}>`).exec(xml)?.[0] ?? '';

type Kind = 'date' | 'money' | 'percent' | 'grouped' | 'plain';
interface Style {
  kind: Kind;
  fill: string | null;
}

/** Qué muestra un formato de número de Excel. Los 14 a 22 y 45 a 47 son las fechas de fábrica. */
export function formatKind(id: number, code: string | undefined): Kind {
  if (code === undefined) {
    if ((id >= 14 && id <= 22) || (id >= 45 && id <= 47)) return 'date';
    if (id === 9 || id === 10) return 'percent';
    if (id >= 5 && id <= 8) return 'money';
    return id === 3 || id === 4 ? 'grouped' : 'plain';
  }
  if (/\$/.test(code)) return 'money';
  // Sin lo que va entre comillas o corchetes, ni las letras escapadas.
  const bare = code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
  if (/[dmyhs]/i.test(bare)) return 'date';
  if (/%/.test(bare)) return 'percent';
  return /[#0],[#0]/.test(bare) ? 'grouped' : 'plain';
}

function readStyles(xml: string): Style[] {
  const codes = new Map(
    [...xml.matchAll(/<numFmt ([^>]*)>/g)].map((m) => [
      Number(attr(m[1], 'numFmtId')),
      attr(m[1], 'formatCode') ?? '',
    ]),
  );
  const fills = [
    ...block(xml, 'fills').matchAll(/<fill>([\s\S]*?)<\/fill>|<fill\/>/g),
  ].map((m) => {
    const solid = /patternType="solid"/.test(m[1] ?? '');
    const color = /<fgColor ([^>]*)>/.exec(m[1] ?? '')?.[1] ?? '';
    const rgb = attr(color, 'rgb') ?? null;
    return solid && rgb !== 'FFFFFFFF' ? rgb : null;
  });
  return [...block(xml, 'cellXfs').matchAll(/<xf ([^>]*)>/g)].map((m) => {
    const id = Number(attr(m[1], 'numFmtId') ?? 0);
    return {
      kind: formatKind(id, codes.get(id)),
      fill: fills[Number(attr(m[1], 'fillId') ?? 0)] ?? null,
    };
  });
}

const number = (value: number, options: Intl.NumberFormatOptions = {}) =>
  value.toLocaleString('es-AR', { maximumFractionDigits: 2, ...options });

export function formatDate(date: Date): string {
  const iso = date.toISOString();
  const day = `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  const time = iso.slice(11, 16);
  return time === '00:00' ? day : `${day} ${time}`;
}

function numberCell(value: number, kind: Kind): Pick<Cell, 'text' | 'value'> {
  if (kind === 'date' && value >= 1) {
    // Al segundo: el número de serie trae restos de redondeo.
    const date = new Date(EPOCH + Math.round(value * 86_400) * 1000);
    return { value: date, text: formatDate(date) };
  }
  if (kind === 'money')
    return {
      value,
      text: `${value < 0 ? '-' : ''}$ ${number(Math.abs(value))}`,
    };
  if (kind === 'percent') return { value, text: `${number(value * 100)}%` };
  return { value, text: number(value, { useGrouping: kind === 'grouped' }) };
}

/** "A" → 0, "B" → 1, "AA" → 26. */
const columnIndex = (letters: string) =>
  [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

function readSheet(xml: string, shared: string[], styles: Style[]): SheetRow[] {
  const rows: SheetRow[] = [];
  for (const row of xml.matchAll(/<row ([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const cells: Cell[] = [];
    for (const c of (row[2] ?? '').matchAll(
      /<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,
    )) {
      const column = columnIndex(/r="([A-Z]+)/.exec(c[1])?.[1] ?? 'A');
      while (cells.length < column) cells.push(EMPTY);
      const style = styles[Number(attr(c[1], 's') ?? 0)] ?? {
        kind: 'plain',
        fill: null,
      };
      const type = attr(c[1], 't');
      const v = /<v>([\s\S]*?)<\/v>/.exec(c[2] ?? '')?.[1];
      const text =
        type === 'inlineStr'
          ? richText(c[2] ?? '')
          : v === undefined
            ? ''
            : type === 's'
              ? (shared[Number(v)] ?? '')
              : type === 'b'
                ? v === '1'
                  ? 'VERDADERO'
                  : 'FALSO'
                : type === 'str' || type === 'e'
                  ? decode(v)
                  : undefined;
      cells.push({
        ...(text === undefined
          ? numberCell(Number(v), style.kind)
          : { text, value: text === '' ? null : text }),
        fill: style.fill,
      });
    }
    if (cells.some((c) => c.text.trim() !== ''))
      rows.push({ number: Number(attr(row[1], 'r')), cells });
  }
  return rows;
}

/** Todas las hojas, en el orden de la planilla, también las ocultas. */
export function readWorkbook(content: Buffer): Sheet[] {
  const files = unzip(content);
  const text = (name: string) => files.get(name)?.() ?? '';
  const book = text('xl/workbook.xml');
  if (!book) throw new Error('el archivo no es un .xlsx');
  const shared = [
    ...text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g),
  ].map((m) => richText(m[1] ?? ''));
  const styles = readStyles(text('xl/styles.xml'));
  const targets = new Map(
    [
      ...text('xl/_rels/workbook.xml.rels').matchAll(/<Relationship ([^>]*)>/g),
    ].map((m) => [attr(m[1], 'Id'), attr(m[1], 'Target') ?? '']),
  );
  return [...book.matchAll(/<sheet ([^>]*)>/g)].map((m) => {
    const target = targets.get(attr(m[1], 'r:id')) ?? '';
    const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
    return {
      name: attr(m[1], 'name') ?? '',
      rows: readSheet(text(path), shared, styles),
    };
  });
}

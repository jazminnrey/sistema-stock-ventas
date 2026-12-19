import { strFromU8, unzipSync } from 'fflate';

/**
 * Lector mínimo de `.xlsx` para los e2e de exportar (HU-13): nombre de la hoja y las filas de la primera,
 * con textos, números y celdas vacías como `null`. No es para la app: solo para revisar lo que bajó.
 * `fflate` llega con `write-excel-file`; no es una dependencia nueva.
 */
export function readXlsx(content: Buffer): {
  sheet: string;
  rows: (string | number | null)[][];
} {
  const files = unzipSync(new Uint8Array(content));
  const text = (name: string) => (files[name] ? strFromU8(files[name]) : '');

  const shared = [
    ...text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g),
  ].map((m) =>
    unescape(
      [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(''),
    ),
  );
  const sheet =
    /<sheet [^>]*name="([^"]*)"/.exec(text('xl/workbook.xml'))?.[1] ?? '';

  const rows: (string | number | null)[][] = [];
  for (const row of text('xl/worksheets/sheet1.xml').matchAll(
    /<row [^>]*>([\s\S]*?)<\/row>/g,
  )) {
    const cells: (string | number | null)[] = [];
    for (const c of row[1].matchAll(
      /<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,
    )) {
      const col = columnIndex(c[1]);
      while (cells.length < col) cells.push(null);
      const type = /t="([^"]+)"/.exec(c[2])?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(c[3] ?? '')?.[1];
      const inline = /<t[^>]*>([\s\S]*?)<\/t>/.exec(c[3] ?? '')?.[1];
      cells.push(
        type === 's'
          ? shared[Number(v)]
          : type === 'inlineStr'
            ? unescape(inline ?? '')
            : v === undefined
              ? null
              : Number(v),
      );
    }
    rows.push(cells);
  }
  return { sheet: unescape(sheet), rows };
}

/** "A" → 0, "B" → 1, "AA" → 26. */
function columnIndex(letters: string): number {
  return [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
}

function unescape(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/** Número de serie de Excel para una hora de reloj (por ejemplo, 18/12/2026 20:55). */
export function excelSerial(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
) {
  return (
    (Date.UTC(year, month - 1, day, hour, minute) - Date.UTC(1899, 11, 30)) /
    86_400_000
  );
}

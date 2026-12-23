import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { excelSerial } from './xlsx.js';

/**
 * Planilla inventada con la forma de "CB - BASE DATOS GENERAL" (HU-31), armada a mano como la exporta Google.
 * `fflate` llega con `write-excel-file`; no es una dependencia nueva.
 */
type Value = string | number | { date: number } | { money: number } | null;
type Row = Value[] | { fill: true; cells: Value[] };

export const on = (day: number, month: number, hour = 0, minute = 0) => ({
  date: excelSerial(2026, month, day, hour, minute),
});
const $ = (money: number) => ({ money });

const DETALLE_10: Row[] = [
  ['📅 01-10-2026'],
  ['ANGY', on(1, 10), 'CB-01', 'REMERA', 2, $(100), $(200), 'EFECTIVO', ''],
  [
    'angy',
    on(1, 10),
    'CB-02',
    'JEAN',
    1,
    $(300),
    $(300),
    'PROMO',
    '200 efectivo/ 100 transf',
  ],
  ['GI', on(1, 10), 'CB-03', 'TOP', 1, $(50), $(50), 'PROMO', 'sin aclarar'],
  [
    'GI',
    on(1, 10),
    'CB-04',
    'BUZO',
    1,
    $(400),
    $(0),
    'A CUENTA',
    'A CUENTA | PENDIENTE: $400,00',
  ],
  [
    'GI',
    on(1, 10),
    null,
    'PAGO CUENTA - inventada uno',
    null,
    null,
    $(150),
    'QR',
    'ABONA',
  ],
  [
    'GI',
    on(1, 10),
    null,
    'MOVIMIENTO EFECTIVO - RETIRO',
    null,
    null,
    $(-900),
    'CAJA',
    'CAJA',
  ],
  ['TOTAL DEL DÍA (sin CAJA)', null, null, null, null, null, $(700)],
  // La columna FECHA quedó en el día anterior: vale el título.
  ['📅 02-10-2026'],
  ['ANGY', on(1, 10), 'CB-01', 'REMERA', 1, $(100), $(100), 'TARJETA', ''],
  ['TOTAL DEL DÍA (sin CAJA)', null, null, null, null, null, $(110)],
  // Domingo: vale la fecha de las líneas.
  ['📅 04-10-2026'],
  [
    'ANGY',
    on(3, 10),
    'CB-01',
    'REMERA',
    1,
    $(100),
    $(100),
    'TRANSFERENCIA',
    'debito',
  ],
  ['TOTAL DEL DÍA (sin CAJA)', null, null, null, null, null, $(100)],
];
const CORDOBA: Row[] = [
  ['', '', '', 'NOTAS CORDOBA'],
  [
    'VENDEDORA',
    'FECHA',
    'CODIGO',
    'DESCRIPCION',
    'CANTIDAD',
    'PRECIO',
    'SUBTOTAL',
    'MEDIO DE PAGO',
    'NOTAS',
    'OBSERVACION',
  ],
  {
    fill: true,
    cells: [
      'ANGY',
      on(5, 10),
      'CB-01',
      'REMERA',
      1,
      100,
      null,
      null,
      'INVENTADA CBA',
      'PAGADO TRANSF 6/10',
    ],
  },
  {
    fill: true,
    cells: [
      'ANGY',
      on(5, 10),
      'CB-02',
      'JEAN',
      1,
      300,
      null,
      null,
      'INVENTADA CBA',
      'vuelve a la venta',
    ],
  },
  ['ANGY', on(6, 10), 'CB-03', 'TOP', 1, 50, null, null, 'FICTICIA CBA'],
];
const CUENTAS: Row[] = [
  ['CHICAS BONITAS', 'CUENTAS PENDIENTES'],
  [
    'ID',
    'FECHA_APERTURA',
    'CLIENTE',
    'TIPO',
    'DETALLE',
    'TOTAL',
    'SALDO',
    'ABONADO',
    'ESTADO',
    'FECHA_ULT_PAGO',
    'VENDEDORA_APERTURA',
    'PAGOS',
  ],
  [
    'C1',
    on(1, 10, 10, 30),
    'INVENTADA  UNO',
    'A CUENTA',
    '1 x BUZO',
    $(400),
    $(250),
    $(150),
    'PENDIENTE',
    null,
    null,
    '2026-10-01 11:00 | GI cobró $150,00 | QR | ABONA',
  ],
  [
    'C2',
    on(2, 10, 18, 0),
    'Inventada Uno',
    'A CUENTA',
    '1 x JEAN',
    $(300),
    $(0),
    $(300),
    'SALDADA',
    null,
    null,
    '2026-10-02 18:05 | GI cobró $300,00 | EFECTIVO | ABONA',
  ],
  [
    'C3',
    on(3, 10, 9, 0),
    'FICTICIA DOS',
    'SEÑA',
    '1 x VESTIDO',
    $(500),
    $(400),
    $(100),
    'PENDIENTE',
  ],
];
const VANE: Row[] = [
  [
    'FECHA',
    'CLIENTE',
    'DETALLE',
    'TOTAL',
    'SALDO',
    'ABONADO',
    'ESTADO',
    'FECHA_ULT_PAGO',
    'PAGOS',
  ],
  // Copia vieja de la primera de CUENTAS: no entra dos veces.
  [
    on(1, 10, 10, 30),
    'INVENTADA UNO',
    '1 x BUZO',
    $(400),
    $(400),
    $(0),
    'PENDIENTE',
  ],
  ['SIN FECHA', 'VANE INVENTADA', 'X4', $(80), $(80), $(0), 'PENDIENTE'],
];

export const SHEETS: Record<string, Row[]> = {
  'DETALLE 2026-10': DETALLE_10,
  CUENTAS,
  CORDOBA,
  'Hoja 19': [],
  'VANE INVENTADA': VANE,
};

/** Escribe el `.xlsx` en una carpeta temporal y devuelve la ruta. */
export function writeWorkbook(sheets: Record<string, Row[]> = SHEETS): string {
  const names = Object.keys(sheets);
  const files: Record<string, Uint8Array> = {
    'xl/workbook.xml': strToU8(
      `<workbook><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<Relationships>${names.map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`,
    ),
    // Estilos: 0 normal, 1 fecha, 2 plata, 3 con color.
    'xl/styles.xml': strToU8(
      '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="&quot;$&quot;#,##0"/></numFmts>' +
        '<fills><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFF0000"/></patternFill></fill></fills>' +
        '<cellXfs><xf numFmtId="0" fillId="0"/><xf numFmtId="164" fillId="0"/><xf numFmtId="165" fillId="0"/><xf numFmtId="0" fillId="1"/></cellXfs></styleSheet>',
    ),
  };
  names.forEach((name, i) => {
    const rows = sheets[name].map((row, r) => {
      const [cells, fill] = Array.isArray(row)
        ? [row, false]
        : [row.cells, true];
      return `<row r="${r + 1}">${cells.map((v, c) => cellXml(v, String.fromCharCode(65 + c) + (r + 1), fill)).join('')}</row>`;
    });
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(
      `<worksheet><sheetData>${rows.join('')}</sheetData></worksheet>`,
    );
  });
  const path = join(
    mkdtempSync(join(tmpdir(), 'planilla-')),
    'planilla-ficticia.xlsx',
  );
  writeFileSync(path, zipSync(files));
  return path;
}

function cellXml(value: Value, ref: string, fill: boolean): string {
  const plain = fill ? 3 : 0;
  if (value === null || value === '') return `<c r="${ref}" s="${plain}"/>`;
  if (typeof value === 'string')
    return `<c r="${ref}" s="${plain}" t="inlineStr"><is><t>${value.replaceAll('&', '&amp;')}</t></is></c>`;
  if (typeof value === 'number')
    return `<c r="${ref}" s="${plain}"><v>${value}</v></c>`;
  return 'date' in value
    ? `<c r="${ref}" s="1"><v>${value.date}</v></c>`
    : `<c r="${ref}" s="2"><v>${value.money}</v></c>`;
}

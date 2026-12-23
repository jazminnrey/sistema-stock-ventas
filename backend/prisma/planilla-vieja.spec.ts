import { similarNames, splitFromNote, trialStatus } from './planilla-vieja.js';
import { formatKind } from './xlsx-reader.js';

describe('leer la planilla (HU-31)', () => {
  it.each([
    ['13.000 efectivo/ 1000 transf', 14000, 'CASH 13000, TRANSFER 1000'],
    ['20000 EN EFECTIVO/ RESTO CON QR', 26400, 'CASH 20000, QR 6400'],
    ['$7400 TRANSF. $37600 EF', 45000, 'TRANSFER 7400, CASH 37600'],
  ])('pago mixto en la nota: %s', (note, amount, expected) => {
    const parts = splitFromNote(note, amount)!;
    expect(parts.map((p) => `${p.method} ${p.amount}`).join(', ')).toBe(
      expected,
    );
  });

  it.each([
    ['$20.000 EFT 2.170 TRANSF', 21270], // No suma el importe.
    ['CAMBIO POR VALE. DIF $3200 QR', 20200],
    ['2x7.000 en efectivo', 7000],
    ['', 100],
  ])('no parte el pago si no está claro: %s', (note, amount) => {
    expect(splitFromNote(note, amount)).toBeNull();
  });

  it.each([
    ['CLIENTA CBA', 'JEAN', 'PAGADO- TRANSFERENCIA', true, 'PAID'],
    ['CLIENTA CBA', 'JEAN', 'PAGDO', true, 'PAID'],
    ['CLIENTA', 'JEAN', 'pasado a cuentas y pagado', true, 'PAID'],
    ['CLIENTA', 'JEAN', 'NO PAGADO /LLEVADO · pagado 14/9', true, 'PAID'],
    ['CLIENTA', 'JEAN', 'NO PAGADO /LLEVADO', true, 'UNCLEAR'],
    ['CLIENTA', 'JEAN', 'PAGADO LA MITAD 10/11', true, 'UNCLEAR'],
    ['CLIENTA', 'JEAN', 'pasado acuenta', true, 'ACCOUNT'],
    ['CLIENTA', 'JEAN', 'VUELVE A LA VENTA', true, 'RETURNED'],
    ['CLIENTA', 'JEAN', 'descontado pagado · VUELVE', true, 'RETURNED'],
    ['22-01 devuelve', 'JEAN', '', true, 'RETURNED'],
    ['CAMBIO', 'CB-01 X CB-02', 'descontado y vuelto', true, 'EXCHANGE'],
    ['CLIENTA', 'JEAN ULTIMO PREMIO', '', false, 'ON_TRIAL'],
    ['CLIENTA', 'JEAN', '', true, 'UNCLEAR'],
    ['', 'JEAN', '', false, 'UNCLEAR'],
  ] as const)(
    'estado de Córdoba: %s | %s | %s',
    (customer, description, observation, colored, status) => {
      expect(trialStatus(customer, description, observation, colored)).toBe(
        status,
      );
    },
  );

  it('avisa nombres parecidos, sin juntar los cortos', () => {
    expect(
      similarNames(['CINTIA FICTICIA', 'Cinthia Ficticia', 'MIRIAN', 'MARIAN']),
    ).toEqual([['CINTIA FICTICIA', 'Cinthia Ficticia']]);
  });

  it.each([
    [14, undefined, 'date'],
    [164, 'dd"/"mm"/"yyyy', 'date'],
    [165, '"$"#,##0.00', 'money'],
    [166, '[$ $]#,##0', 'money'],
    [167, '#,##0', 'grouped'],
    [0, undefined, 'plain'],
  ])('formato de número %s %s', (id, code, kind) => {
    expect(formatKind(id, code)).toBe(kind);
  });
});

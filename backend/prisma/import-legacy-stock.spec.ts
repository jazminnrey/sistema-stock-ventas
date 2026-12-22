import { parseLegacyQuantity, readLegacyArgs } from './import-legacy-stock.js';

// HU-17: cómo se leen las celdas y los argumentos (contrato S4 §3.9).
describe('import-legacy-stock', () => {
  it.each([
    ['12', 12],
    [' 0 ', 0],
    ['-4', -4],
    ['', null],
    ['  ', null],
    ['uno', undefined],
    ['1,5', undefined],
    ['99999999999', undefined],
  ])('cantidad "%s" → %s', (raw, expected) => {
    expect(parseLegacyQuantity(raw)).toBe(expected);
  });

  it('sin --apply no guarda', () => {
    expect(
      readLegacyArgs(['--file', 'a.csv', '--season', 'SUMMER_2022_2023']),
    ).toEqual({ file: 'a.csv', season: 'SUMMER_2022_2023', apply: false });
  });

  it.each([
    [['--season', 'SUMMER_2022_2023'], 'Falta --file'],
    [['--file', 'a.csv'], 'Falta --season'],
    [['--file', 'a.csv', '--season', 'verano'], 'Falta --season'],
  ])('argumentos incompletos: %j', (argv, message) => {
    expect(() => readLegacyArgs(argv)).toThrow(message);
  });
});

import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  argentinaWallClock,
  dayRange,
  daysInRange,
  FROM_AFTER_TO_MESSAGE,
  RANGE_TOO_LONG_MESSAGE,
  todayInArgentina,
  ValidRange,
} from './date-range.js';

describe('rango de días en hora de Argentina', () => {
  it('hoy en Argentina: a las 01:00 UTC todavía es el día anterior', () => {
    expect(todayInArgentina(new Date('2026-12-19T01:00:00Z'))).toBe(
      '2026-12-18',
    );
    expect(todayInArgentina(new Date('2026-12-19T03:00:00Z'))).toBe(
      '2026-12-19',
    );
  });

  it('dayRange va de la medianoche de from a la del día siguiente a to', () => {
    expect(dayRange('2026-12-01', '2026-12-18')).toEqual({
      gte: new Date('2026-12-01T03:00:00Z'),
      lt: new Date('2026-12-19T03:00:00Z'),
    });
  });

  it('daysInRange cuenta los dos extremos', () => {
    expect(daysInRange('2026-12-18', '2026-12-18')).toBe(1);
    expect(daysInRange('2026-01-01', '2026-12-31')).toBe(365);
    expect(daysInRange('2028-01-01', '2028-12-31')).toBe(366);
  });

  it('argentinaWallClock corre 3 horas: 23:55 UTC se ve 20:55', () => {
    expect(
      argentinaWallClock(new Date('2026-12-18T23:55:00Z')).toISOString(),
    ).toBe('2026-12-18T20:55:00.000Z');
  });
});

class Range {
  from?: string;
  @ValidRange()
  to?: string;
}

const messages = async (plain: object) =>
  (await validate(plainToInstance(Range, plain))).flatMap((e) =>
    Object.values(e.constraints ?? {}),
  );

describe('ValidRange', () => {
  it('acepta el mismo día y hasta 366 días', async () => {
    expect(await messages({ from: '2026-12-18', to: '2026-12-18' })).toEqual(
      [],
    );
    expect(await messages({ from: '2026-01-01', to: '2027-01-01' })).toEqual(
      [],
    );
  });

  it('desde posterior a hasta', async () => {
    expect(await messages({ from: '2026-12-18', to: '2026-12-17' })).toEqual([
      FROM_AFTER_TO_MESSAGE,
    ]);
  });

  it('más de 366 días', async () => {
    expect(await messages({ from: '2026-01-01', to: '2027-01-02' })).toEqual([
      RANGE_TOO_LONG_MESSAGE,
    ]);
  });

  it('con una sola fecha o con formato inválido no dice nada (lo avisa otro validador)', async () => {
    expect(await messages({ to: '2026-12-18' })).toEqual([]);
    expect(await messages({ from: '18/12/2026', to: '2026-12-18' })).toEqual(
      [],
    );
  });
});

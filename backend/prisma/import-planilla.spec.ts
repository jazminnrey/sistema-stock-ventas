import { Prisma } from '@prisma/client';
import {
  cardPriceFrom,
  codeGroup,
  collapseSpaces,
  ImportError,
  parseAmount,
  parseQuantity,
  readArgs,
  surchargePct,
} from './import-planilla.js';

// HU-16: cómo se leen las celdas de la planilla (contrato S4 §3.8, §8 #16 a #20).
describe('import-planilla', () => {
  describe('parseAmount', () => {
    it.each([
      ['12150', '12150'],
      ['12.150', '12150'],
      ['$ 12.150', '12150'],
      ['$9600', '9600'],
      ['$12.150,00', '12150'],
      ['$12,150.00', '12150'],
      ['1.234.567', '1234567'],
      ['12,150', '12150'],
      ['12,5', '12.5'],
      ['12.50', '12.5'],
      ['$ 4.000,50', '4000.5'],
      [' 0 ', '0'],
    ])('entiende "%s" como %s', (raw, expected) => {
      expect(parseAmount(raw)?.toString()).toBe(expected);
    });

    it('vacío o solo "$" es null', () => {
      expect(parseAmount('')).toBeNull();
      expect(parseAmount(' $ ')).toBeNull();
    });

    it.each([
      '12,5,0',
      '12.1500',
      '1.2.3',
      '12.150,5,0',
      '1,234.5678',
      '-100',
      'abc',
      '12 pesos',
      '.50',
      '99999999999',
    ])('no adivina "%s"', (raw) => {
      expect(parseAmount(raw)).toBeUndefined();
    });
  });

  describe('parseQuantity', () => {
    it('vacía es 0 y acepta enteros', () => {
      expect(parseQuantity('')).toBe(0);
      expect(parseQuantity(' 7 ')).toBe(7);
      expect(parseQuantity('0')).toBe(0);
    });
    it.each(['2,5', '-1', '1.000', 'dos', '99999999999'])(
      'no entiende "%s"',
      (raw) => {
        expect(parseQuantity(raw)).toBeUndefined();
      },
    );
  });

  describe('codeGroup', () => {
    it.each([
      ['CB01-01', 1],
      ['CB-01-01', 1],
      ['CB104-01', 104],
      ['CB-105-05', 105],
    ])('%s es el grupo %i', (code, group) => {
      expect(codeGroup(code)).toBe(group);
    });
    it.each(['XX-01', 'CB01', 'CBA-01', '01-01'])(
      '%s no tiene grupo',
      (code) => {
        expect(codeGroup(code)).toBeUndefined();
      },
    );
  });

  it('collapseSpaces junta espacios y saltos de línea', () => {
    expect(collapseSpaces('  CAMISA \n BLANCA\t CON  BOTONES ')).toBe(
      'CAMISA BLANCA CON BOTONES',
    );
  });

  describe('precio tarjeta y recargo (§8 #20)', () => {
    const d = (v: string | number) => new Prisma.Decimal(v);
    it('el % sale de tarjeta ÷ efectivo, con 2 decimales', () => {
      expect(surchargePct(d(10000), d(13500)).toString()).toBe('35');
      expect(surchargePct(d(12150), d(16400)).toString()).toBe('34.98');
      expect(surchargePct(d(9000), d(12000)).toString()).toBe('33.33');
      expect(surchargePct(d(10000), d(5000)).toString()).toBe('-50');
    });
    it('sin tarjeta: efectivo × 1,35 al múltiplo de $10 más cercano', () => {
      expect(cardPriceFrom(d(12150), d(35)).toString()).toBe('16400');
      expect(cardPriceFrom(d(10000), d(35)).toString()).toBe('13500');
      expect(cardPriceFrom(d(1003), d(35)).toString()).toBe('1350');
    });
  });

  describe('readArgs', () => {
    it('lee --skip y --cash-only repetidos por separado', () => {
      expect(
        readArgs([
          '--file',
          'p.csv',
          '--categories',
          'c.csv',
          '--user',
          'maria',
          '--skip',
          'CB105-05',
          '--skip',
          'CB01-01',
          '--cash-only',
          'CB88-11',
          '--cash-only',
          'CB88-12',
          '--apply',
        ]),
      ).toEqual({
        file: 'p.csv',
        categories: 'c.csv',
        user: 'maria',
        skip: ['CB105-05', 'CB01-01'],
        cashOnly: ['CB88-11', 'CB88-12'],
        apply: true,
      });
    });
    it('sin --apply es una prueba', () => {
      expect(
        readArgs(['--file', 'p', '--categories', 'c', '--user', 'u']).apply,
      ).toBe(false);
    });
    it('faltan obligatorios o sobra uno: error', () => {
      expect(() => readArgs(['--file', 'p'])).toThrow(
        new ImportError('Falta --categories, --user'),
      );
      expect(() =>
        readArgs(['--file', 'p', '--categories', 'c', '--user', 'u', '--x']),
      ).toThrow(ImportError);
    });
  });
});

import { Prisma } from '@prisma/client';
import { formatPesos } from './money.js';

describe('formatPesos', () => {
  it('sin centavos: punto para los miles', () => {
    expect(formatPesos(new Prisma.Decimal(12000))).toBe('$ 12.000');
    expect(formatPesos(new Prisma.Decimal('1234567.00'))).toBe('$ 1.234.567');
    expect(formatPesos(new Prisma.Decimal(500))).toBe('$ 500');
  });

  it('con centavos: siempre dos, después de la coma', () => {
    expect(formatPesos(new Prisma.Decimal('12000.5'))).toBe('$ 12.000,50');
    expect(formatPesos(new Prisma.Decimal('0.05'))).toBe('$ 0,05');
  });
});

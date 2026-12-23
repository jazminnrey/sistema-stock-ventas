import { lastBusinessDay } from './business-days.js';

// Contrato S5 §4.1: lunes a sábado, sin feriados; el día de la compra es el día 1.
describe('lastBusinessDay', () => {
  const last = (from: string, ...closed: string[]) =>
    lastBusinessDay(from, new Set(closed));

  it('10 días contando el de la compra, sin el domingo', () => {
    expect(last('2026-06-01')).toBe('2026-06-11');
  });
  it('un feriado cerrado corre el vencimiento', () => {
    expect(last('2026-06-01', '2026-06-03')).toBe('2026-06-12');
  });
  it('un feriado que cae domingo no cuenta dos veces', () => {
    expect(last('2026-06-01', '2026-06-07')).toBe('2026-06-11');
  });
  it('comprar un domingo o un feriado es como comprar el primer día hábil siguiente', () => {
    expect(last('2026-05-31')).toBe('2026-06-11');
    expect(last('2026-06-01', '2026-06-01')).toBe(last('2026-06-02'));
  });
  it('el último día nunca es un día cerrado', () => {
    expect(last('2026-06-01', '2026-06-11')).toBe('2026-06-12');
  });
});

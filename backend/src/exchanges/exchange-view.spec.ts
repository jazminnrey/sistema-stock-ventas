import { candidateStatus } from './exchange-view.js';

// Contrato S5 §3.2: si se cumplen varios motivos, gana el primero.
describe('candidateStatus', () => {
  const status = (
    priceKind: 'REGULAR' | 'PROMO' | 'QUANTITY' | 'CASH_ONLY' | null,
    remaining: number,
    today: string,
  ) => candidateStatus({ priceKind, remaining, lastDay: '2026-06-11' }, today);

  it('el último día todavía se puede; al siguiente, no', () => {
    expect(status('REGULAR', 1, '2026-06-11')).toBe('ELIGIBLE');
    expect(status('REGULAR', 1, '2026-06-12')).toBe('EXPIRED');
  });
  it('promoción, precio por cantidad y solo contado no tienen cambio', () => {
    for (const kind of ['PROMO', 'QUANTITY', 'CASH_ONLY'] as const) {
      expect(status(kind, 1, '2026-06-12')).toBe('EXCLUDED');
    }
  });
  it('una venta anterior: no se sabe, salvo que ya venció', () => {
    expect(status(null, 1, '2026-06-11')).toBe('UNKNOWN');
    expect(status(null, 1, '2026-06-12')).toBe('EXPIRED');
  });
  it('sin unidades para cambiar gana a todo lo demás', () => {
    expect(status('PROMO', 0, '2026-06-12')).toBe('EXCHANGED');
  });
});

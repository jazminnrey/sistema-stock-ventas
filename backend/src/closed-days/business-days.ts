/** Plazo para cambiar y para usar un saldo, en días hábiles (contrato S5 §4.1). */
export const EXCHANGE_DAYS = 10;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Un día aaaa-mm-dd como lo guarda una columna `date`. */
export const toDateColumn = (day: string) => new Date(`${day}T00:00:00Z`);
export const fromDateColumn = (date: Date) => date.toISOString().slice(0, 10);

/**
 * Último día del plazo, inclusive (contrato S5 §4.1): cuenta de lunes a sábado sin los feriados con el local
 * cerrado. `from` es el día 1; si estaba cerrado, lo es el primer día hábil siguiente.
 */
export function lastBusinessDay(from: string, closed: Set<string>): string {
  let time = toDateColumn(from).getTime();
  for (let counted = 0; ; time += DAY_MS) {
    const date = new Date(time);
    const day = fromDateColumn(date);
    if (date.getUTCDay() !== 0 && !closed.has(day)) counted += 1;
    if (counted === EXCHANGE_DAYS) return day;
  }
}

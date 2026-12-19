import { ValidateBy } from 'class-validator';

/** Argentina no tiene horario de verano: siempre UTC−3. */
const AR_OFFSET = '-03:00';
const AR_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Rango máximo de un historial o una exportación de ventas (contrato S4 §3.3, §8 #8). */
export const MAX_RANGE_DAYS = 366;

export const DATE_MESSAGE = 'La fecha tiene que tener el formato aaaa-mm-dd';
export const FROM_AFTER_TO_MESSAGE =
  'La fecha desde no puede ser posterior a la fecha hasta';
export const RANGE_TOO_LONG_MESSAGE = 'El rango puede ser de hasta 366 días';
export const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Hoy en Argentina, como aaaa-mm-dd. */
export function todayInArgentina(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
  }).format(now);
}

/** Medianoche de ese día en Argentina. */
export function startOfDay(day: string): Date {
  return new Date(`${day}T00:00:00${AR_OFFSET}`);
}

/** Desde el comienzo de `from` hasta el final de `to` (inclusive), en hora de Argentina. */
export function dayRange(from: string, to: string): { gte: Date; lt: Date } {
  return {
    gte: startOfDay(from),
    lt: new Date(startOfDay(to).getTime() + DAY_MS),
  };
}

/** Cantidad de días de `from` a `to`, contando los dos. */
export function daysInRange(from: string, to: string): number {
  return (
    Math.round(
      (startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS,
    ) + 1
  );
}

/**
 * La misma hora de reloj de Argentina, pero como si fuera UTC. Sirve para escribir una fecha en Excel, que
 * no tiene zona horaria y toma la hora UTC tal cual.
 */
export function argentinaWallClock(date: Date): Date {
  return new Date(date.getTime() - AR_OFFSET_MS);
}

/**
 * Va en `to`: no anterior a `from` y hasta 366 días (§3.3). Solo revisa si vienen las dos fechas y con
 * formato válido; el formato lo avisan sus propios validadores.
 */
export function ValidRange() {
  const check = (from: unknown, to: unknown) => {
    if (
      typeof from !== 'string' ||
      typeof to !== 'string' ||
      !DAY_PATTERN.test(from) ||
      !DAY_PATTERN.test(to) ||
      Number.isNaN(startOfDay(from).getTime()) ||
      Number.isNaN(startOfDay(to).getTime())
    ) {
      return null;
    }
    if (from > to) return FROM_AFTER_TO_MESSAGE;
    if (daysInRange(from, to) > MAX_RANGE_DAYS) return RANGE_TOO_LONG_MESSAGE;
    return null;
  };
  return ValidateBy({
    name: 'validRange',
    validator: {
      validate: (to: unknown, args) =>
        check((args!.object as { from?: unknown }).from, to) === null,
      defaultMessage: (args) =>
        check((args!.object as { from?: unknown }).from, args!.value) ??
        FROM_AFTER_TO_MESSAGE,
    },
  });
}

/** Un día aaaa-mm-dd que existe en el calendario. */
export function isDay(value: unknown): boolean {
  if (typeof value !== 'string' || !DAY_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/**
 * Fecha aaaa-mm-dd con un solo mensaje: con dos validadores (formato y fecha ISO) el mensaje salía
 * repetido.
 */
export function IsDay() {
  return ValidateBy(
    { name: 'isDay', validator: { validate: isDay } },
    { message: DATE_MESSAGE },
  );
}

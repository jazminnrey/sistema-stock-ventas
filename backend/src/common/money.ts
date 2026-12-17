import { Prisma } from '@prisma/client';

const pesos = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });
const pesosWithCents = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Plata en pesos para los mensajes de la API, como en pantalla: "$ 12.000" y, si tiene centavos,
 * "$ 12.000,50" (punto para los miles, coma para los centavos).
 */
export function formatPesos(value: Prisma.Decimal): string {
  const amount = value.toNumber();
  return `$ ${value.isInteger() ? pesos.format(amount) : pesosWithCents.format(amount)}`;
}

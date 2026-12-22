const pesos = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 })
const pesosWithCents = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/**
 * Plata en pesos: "$ 12.000" y, si tiene centavos, "$ 12.000,50". Entre el $ y el número va un espacio
 * que no corta (\u00a0), para que en el celular el monto no quede partido en dos líneas (HU-15).
 */
export function money(value: number) {
  return `$\u00a0${Number.isInteger(value) ? pesos.format(value) : pesosWithCents.format(value)}`
}

/** Precios por cantidad (HU-29): "2 por $ 7.000 · 3 por $ 10.000". */
export const quantityPricesText = (list: { quantity: number; totalPrice: number }[]) =>
  list.map((q) => `${q.quantity} por ${money(q.totalPrice)}`).join(' · ')

/** Un %: 35 → "35", 27.5 → "27,5". */
export const percent = (value: number) => pesos.format(value)

const dateTime = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

/** Fecha ISO UTC de la API → "dd/mm/aaaa hh:mm" en hora de Argentina. */
export function formatDateTime(iso: string) {
  const parts = Object.fromEntries(
    dateTime.formatToParts(new Date(iso)).map((p) => [p.type, p.value]),
  )
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`
}

const time = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

/** Fecha ISO UTC de la API → "hh:mm" en hora de Argentina. */
export const formatTime = (iso: string) => time.format(new Date(iso))

/** Hoy en Argentina como "aaaa-mm-dd" (el formato de los filtros de fecha de la API). */
export const todayInArgentina = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(
    new Date(),
  )

/** "aaaa-mm-dd" → "dd/mm/aaaa". */
export function formatDay(day: string) {
  const [y, m, d] = day.split('-')
  return `${d}/${m}/${y}`
}

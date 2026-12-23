import { Link, useSearchParams } from 'react-router'
import { apiErrorMessage } from '@/shared/api/client'
import { formatDay, money, todayInArgentina } from '@/shared/lib/format'
import { cn } from '@/shared/lib/utils'
import { METHOD_LABEL, METHODS, type PaymentMethod } from '@/shared/lib/payments'
import { useDailySales, useMonthlySales } from './api'
import { garments, salesText } from './labels'
import { alertClass, card, field } from '@/shared/lib/styles'
import type { MonthSummary } from './types'

/** Primer año con ventas en la app (contrato S4 §3.5). */
const FIRST_YEAR = 2026

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
]
const MONTH_SHORT = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
]

const label = 'text-sm font-semibold text-brand-ink'

/** Monto corto arriba de cada barra: "1,2 M", "350 mil"; en 0, nada (decisión de jazmin, HU-14). */
function shortAmount(value: number) {
  if (value === 0) return ''
  if (value >= 1_000_000)
    return `${(value / 1_000_000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} M`
  if (value >= 1_000) return `${Math.round(value / 1_000).toLocaleString('es-AR')} mil`
  return money(value)
}

/** El mes que se ve al entrar o al cambiar de año: el actual en el año actual; si no, diciembre. */
function defaultMonth(year: number, today: string) {
  return year === Number(today.slice(0, 4)) ? Number(today.slice(5, 7)) - 1 : 11
}

/**
 * /ventas-por-mes (RF-40; contrato S4 §3.5; demo `v-meses`), solo la jefa. Los 12 meses del año en barras y,
 * del mes elegido, lo vendido, la cantidad de ventas, el ticket promedio, la variación contra el mes anterior,
 * cada medio de pago y Córdoba. Todos los números los calcula el backend (sin anuladas); el alto y el ancho
 * de las barras es solo dibujo.
 */
export function MonthlySalesPage() {
  const today = todayInArgentina()
  const thisYear = Number(today.slice(0, 4))
  const years = Array.from({ length: thisYear - FIRST_YEAR + 1 }, (_, i) => thisYear - i)
  // `?mes=aaaa-mm` en la URL: así «Volver» desde un día deja el mismo mes.
  const [params, setParams] = useSearchParams()
  const [, y, m] = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(params.get('mes') ?? '') ?? []
  const year = years.includes(Number(y)) ? Number(y) : thisYear
  const month = year === Number(y) ? Number(m) - 1 : defaultMonth(thisYear, today)
  const choose = (nextYear: number, nextMonth: number) =>
    setParams({ mes: `${nextYear}-${String(nextMonth + 1).padStart(2, '0')}` }, { replace: true })
  const setMonth = (next: number) => choose(year, next)
  const data = useMonthlySales(year)
  const months = data.data?.months
  const selected = months?.[month]

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Ventas por mes</h1>
          <p className="mt-1 text-muted">
            Lo cobrado en la app y, antes, en la planilla, sin las anuladas. Tocá un mes para ver el
            detalle.
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-3 sm:w-auto">
          <label className="flex flex-col gap-1">
            <span className={label}>Año</span>
            <select
              value={year}
              onChange={(e) => {
                const next = Number(e.target.value)
                choose(next, defaultMonth(next, today))
              }}
              className={field}
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className={label}>Mes</span>
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className={field}
            >
              {MONTH_NAMES.map((name, i) => (
                <option key={name} value={i}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {data.isPending && <p className="text-muted">Cargando…</p>}
      {data.isError && (
        <p role="alert" className={alertClass}>
          {apiErrorMessage(data.error)}
        </p>
      )}

      {months && selected && (
        <div className={cn('flex flex-col gap-5', data.isPlaceholderData && 'opacity-60')}>
          <MonthBars months={months} selected={month} onSelect={setMonth} />
          <Kpis month={selected} name={MONTH_NAMES[month]} />
          <ByMethod month={selected} name={MONTH_NAMES[month]} />
          <DayByDay month={selected.month} name={MONTH_NAMES[month]} />
        </div>
      )}
    </section>
  )
}

function MonthBars({
  months,
  selected,
  onSelect,
}: {
  months: MonthSummary[]
  selected: number
  onSelect: (month: number) => void
}) {
  const max = Math.max(1, ...months.map((m) => m.total))
  return (
    <div className={card}>
      <div className="grid h-56 grid-cols-12 items-end gap-1 pt-6 sm:h-64 sm:gap-1.5">
        {months.map((m, i) => {
          const on = i === selected
          return (
            <button
              key={m.month}
              type="button"
              onClick={() => onSelect(i)}
              aria-pressed={on}
              aria-label={`${MONTH_NAMES[i]}: ${money(m.total)}`}
              className="group flex h-full min-w-0 flex-col items-center justify-end gap-1.5"
            >
              <span
                className={cn(
                  'relative w-full max-w-14 rounded-t-lg rounded-b-sm transition-colors motion-reduce:transition-none',
                  on ? 'bg-brand' : 'bg-brand-soft group-hover:bg-brand',
                )}
                style={{ height: `${Math.max(4, (m.total / max) * 85)}%` }}
              >
                {/* En el celular solo se ve el monto del mes elegido: los 12 no entran. */}
                <span
                  className={cn(
                    'absolute bottom-full left-1/2 -translate-x-1/2 pb-0.5 text-xs whitespace-nowrap text-muted',
                    !on && 'hidden sm:block',
                  )}
                >
                  {shortAmount(m.total)}
                </span>
              </span>
              <span
                className={cn(
                  'text-xs sm:text-sm',
                  on ? 'font-semibold text-brand-dark' : 'text-muted',
                )}
              >
                {MONTH_SHORT[i]}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** "+18%", "−5%", "0%"; sin dato, "—". Con signo además del color (el color no es la única señal). */
function Change({ pct }: { pct: number | null }) {
  if (pct === null) return <>—</>
  return (
    <span className={cn(pct > 0 && 'text-up', pct < 0 && 'text-down')}>
      {pct > 0 ? '+' : pct < 0 ? '−' : ''}
      {Math.abs(pct)}%
    </span>
  )
}

function Kpis({ month, name }: { month: MonthSummary; name: string }) {
  const kpis = [
    [`Vendido en ${name.toLowerCase()}`, money(month.total)],
    // Los meses de la planilla se cuentan en prendas: no dice cuántas ventas fueron.
    month.legacy?.garments
      ? [
          month.salesCount ? 'Ventas en la app y prendas en la planilla' : 'Prendas en la planilla',
          month.salesCount
            ? `${month.salesCount} y ${month.legacy.garments}`
            : String(month.legacy.garments),
        ]
      : ['Ventas', String(month.salesCount)],
    ['Ticket promedio', month.averageTicket === null ? '—' : money(month.averageTicket)],
    ['Contra el mes anterior', <Change pct={month.changePct} />],
  ] as const
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {kpis.map(([title, value]) => (
        <div key={title} className={card}>
          <p className="text-sm text-muted">{title}</p>
          <p className="mt-1 text-xl font-bold whitespace-nowrap text-brand-ink sm:text-2xl">
            {value}
          </p>
        </div>
      ))}
    </div>
  )
}

function ByMethod({ month, name }: { month: MonthSummary; name: string }) {
  const amountOf = (method: PaymentMethod) =>
    month.byMethod.find((m) => m.method === method)?.amount ?? 0
  const max = Math.max(1, ...month.byMethod.map((m) => m.amount))
  return (
    <div className={card}>
      <h2 className="font-serif text-[19px] font-semibold text-brand-ink">
        {name} por forma de pago
      </h2>
      {/* Una sola grilla, como en la tarjeta del día: las barras quedan alineadas. */}
      <ul className="mt-4 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5">
        {METHODS.map((method) => {
          const amount = amountOf(method)
          return (
            <li key={method} className="contents">
              <span className="text-brand-ink">{METHOD_LABEL[method]}</span>
              <span aria-hidden="true" className="h-3 rounded-md bg-brand-soft">
                <span
                  className="block h-3 rounded-md bg-brand"
                  style={{ width: `${(amount / max) * 100}%` }}
                />
              </span>
              <span className="text-right whitespace-nowrap text-brand-ink">{money(amount)}</span>
            </li>
          )
        })}
      </ul>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-dashed border-brand-line/70 pt-3 text-brand-ink">
        <p>
          Ventas de Córdoba <span className="text-muted">({salesText(month.cordoba.count)})</span>
          <span className="block text-sm text-muted">también suman en el total</span>
        </p>
        <b className="whitespace-nowrap">{money(month.cordoba.amount)}</b>
      </div>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-dashed border-brand-line/70 pt-3 text-brand-ink">
        <p>
          Diferencia cobrada en cambios{' '}
          <span className="text-muted">({month.exchanges.count})</span>
          <span className="block text-sm text-muted">ya suman en el total</span>
        </p>
        <b className="whitespace-nowrap">{money(month.exchanges.collected)}</b>
      </div>
      {month.legacy && month.legacy.collected > 0 && (
        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-dashed border-brand-line/70 pt-3 text-brand-ink">
          <p>
            De la planilla <span className="text-muted">({garments(month.legacy.garments)})</span>
            <span className="block text-sm text-muted">
              ya suma en el total
              {month.legacy.unknownMethod > 0 &&
                `; ${money(month.legacy.unknownMethod)} no tienen forma de pago anotada`}
            </span>
          </p>
          <b className="whitespace-nowrap">{money(month.legacy.collected)}</b>
        </div>
      )}
      {!!month.oldDebts?.count && (
        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-dashed border-brand-line/70 pt-3 text-brand-ink">
          <p>
            Pagos de cuentas viejas <span className="text-muted">({month.oldDebts.count})</span>
            <span className="block text-sm text-muted">ya suman en el total</span>
          </p>
          <b className="whitespace-nowrap">{money(month.oldDebts.collected)}</b>
        </div>
      )}
      {month.payroll.amount > 0 && (
        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-dashed border-brand-line/70 pt-3 text-brand-ink">
          <p>
            Descontado del sueldo
            <span className="block text-sm text-muted">suma en el total, no entra en la caja</span>
          </p>
          <b className="whitespace-nowrap">{money(month.payroll.amount)}</b>
        </div>
      )}
    </div>
  )
}

/** Lo cobrado cada día del mes (HU-31). Tocar un día abre sus ventas. */
function DayByDay({ month, name }: { month: string; name: string }) {
  const daily = useDailySales(month)
  return (
    <div className={cn(card, daily.isPlaceholderData && 'opacity-60')}>
      <h2 className="font-serif text-[19px] font-semibold text-brand-ink">{name} día por día</h2>
      {daily.isPending && <p className="mt-3 text-muted">Cargando…</p>}
      {daily.isError && (
        <p role="alert" className={cn(alertClass, 'mt-3')}>
          {apiErrorMessage(daily.error)}
        </p>
      )}
      {daily.data?.days.length === 0 && (
        <p className="mt-3 text-muted">No hay ventas en este mes.</p>
      )}
      <ul className="mt-3 divide-y divide-brand-line/60">
        {daily.data?.days.map((d) => (
          <li key={d.date}>
            <Link
              to={`/ventas?fecha=${d.date}`}
              className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-1 py-2 hover:bg-brand-soft/40"
            >
              <span>
                <b className="font-semibold text-brand-dark">{formatDay(d.date)}</b>
                <span className="ml-2 text-sm text-muted">
                  {[
                    d.salesCount > 0 && salesText(d.salesCount),
                    d.legacyGarments > 0 && `${garments(d.legacyGarments)} en la planilla`,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'solo cobros'}
                </span>
              </span>
              <span className="whitespace-nowrap text-brand-ink">{money(d.total)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

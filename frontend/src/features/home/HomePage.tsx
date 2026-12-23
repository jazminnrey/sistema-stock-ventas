import { useCash } from '@/features/cash/api'
import {
  Bell,
  ChartColumn,
  Layers,
  Lock,
  LockOpen,
  ShoppingBag,
  ShoppingCart,
  type LucideIcon,
} from 'lucide-react'
import { Link } from 'react-router'
import { useSession } from '@/features/auth/session-context'
import { useDaySummary, useMonthlySales, useSales } from '@/features/sales/api'
import type { SaleSummary } from '@/features/sales/types'
import { useStock } from '@/features/stock/api'
import { METHOD_LABEL } from '@/shared/lib/payments'
import { formatTime, money, todayInArgentina } from '@/shared/lib/format'
import { HealthStatus } from './HealthStatus'
import { SpinningTag } from './SpinningTag'

const TZ = 'America/Argentina/Buenos_Aires'

/** "Buen día", "Buenas tardes" o "Buenas noches" según la hora de Argentina. */
function greeting() {
  const hour = Number(
    new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' }).format(
      new Date(),
    ),
  )
  return hour < 13 ? 'Buen día' : hour < 20 ? 'Buenas tardes' : 'Buenas noches'
}

/** "Domingo 21 de diciembre". */
function longDate() {
  const text = new Intl.DateTimeFormat('es-AR', {
    timeZone: TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
    .format(new Date())
    .replace(',', '')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const garmentsText = (n: number) => (n === 1 ? '1 prenda' : `${n} prendas`)
const methodsText = (s: SaleSummary) => s.methods.map((m) => METHOD_LABEL[m]).join(' + ')

/**
 * Inicio (devolución 06 + dirección 08, aprobado por jazmin el 21/12/2026): la foto del local de fondo,
 * la etiqueta de ropa girando, el saludo sobre vidrio, "Nueva venta" y cómo va el día. Al bajar, las ventas
 * de hoy. Los números salen de la API que ya existe; no hay métricas nuevas.
 */
export function HomePage() {
  const cash = useCash()
  const { user } = useSession()
  const isOwner = user?.role === 'OWNER'
  const today = todayInArgentina()
  const summary = useDaySummary(today, true)
  const sales = useSales({
    from: today,
    to: today,
    sellerId: '',
    method: '',
    channel: '',
    status: 'COMPLETED',
  })
  const list = sales.data?.pages.flatMap((page) => page.items) ?? []
  // Las mismas consultas que la pantalla de Stock: el total de prendas y las que tienen alguna marca.
  const stock = useStock({})
  const alerts = useStock({ stockStatus: 'LOW_OR_OUT' })
  const year = Number(today.slice(0, 4))
  const monthly = useMonthlySales(year, isOwner)
  const thisMonth = monthly.data?.months.find((m) => m.month === today.slice(0, 7))

  const pending = '…'
  const stats: { icon: LucideIcon; label: string; value: string; sub: string }[] = [
    {
      icon: ShoppingBag,
      label: 'Ventas de hoy',
      value: summary.data ? String(summary.data.salesCount) : pending,
      sub: summary.data ? money(summary.data.total) : '',
    },
    {
      icon: Layers,
      label: 'Stock',
      value: stock.data ? String(stock.data.pages[0].total) : pending,
      sub: 'prendas',
    },
    {
      icon: Bell,
      label: 'Alertas',
      value: alerts.data ? String(alerts.data.pages[0].total) : pending,
      sub: 'con poco stock o agotadas',
    },
  ]
  if (isOwner)
    stats.push({
      icon: ChartColumn,
      label: 'Mes',
      value: thisMonth ? money(thisMonth.total) : pending,
      sub: 'vendido',
    })

  return (
    <>
      <section className="flex min-h-[calc(100dvh-56px)] flex-col items-center px-3.5 pt-1 pb-28 sm:px-6">
        {isOwner && !!cash.data?.pendingAlertCount && (
          <Link
            to="/caja"
            className="relative z-10 rounded-xl bg-white p-3 font-semibold text-red-800"
          >
            Avisos de caja ({cash.data.pendingAlertCount}) · Revisar
          </Link>
        )}
        <SpinningTag />

        <div className="enter mt-2 flex flex-col items-center text-center [animation-delay:.5s]">
          <div className="glass mb-4 flex flex-col items-center rounded-[18px] bg-[rgb(255_246_235/0.74)] px-4 pt-2 pb-2.5 sm:px-7.5 sm:pt-2.5 sm:pb-3">
            <h1 className="flex items-center gap-2.5 font-serif text-2xl font-medium text-[#2e1f14] italic sm:gap-4.5 sm:text-[30px]">
              <span
                aria-hidden="true"
                className="h-px w-4.5 bg-linear-to-r from-transparent to-brand-ink/55 sm:w-22"
              />
              {greeting()}, {user?.name}
              <span
                aria-hidden="true"
                className="h-px w-4.5 bg-linear-to-l from-transparent to-brand-ink/55 sm:w-22"
              />
            </h1>
            <p className="mt-0.5 text-[14.5px] font-semibold text-brand-ink">{longDate()}</p>
          </div>
          {/* Abrir o cerrar caja, arriba de Nueva venta (pedido de jazmin, 23/12/2026). Lo ven las dos. */}
          {cash.data?.enabled && (
            <Link
              to={cash.data.session ? '/caja?accion=cerrar' : '/caja'}
              className="bg-gold mb-2.5 inline-flex items-center gap-2.5 rounded-full border border-[rgb(255_220_170/0.6)] px-7.5 py-[11px] text-base font-semibold text-white transition-transform hover:-translate-y-0.5 motion-reduce:transition-none"
            >
              {cash.data.session ? (
                <Lock aria-hidden="true" strokeWidth={1.6} className="size-5" />
              ) : (
                <LockOpen aria-hidden="true" strokeWidth={1.6} className="size-5" />
              )}
              {cash.data.session ? 'Cerrar caja' : 'Abrir caja'}
            </Link>
          )}
          <Link
            to="/ventas/nueva"
            className="bg-gold inline-flex items-center gap-2.5 rounded-full border border-[rgb(255_220_170/0.6)] px-7.5 py-[11px] text-base font-semibold text-white transition-transform hover:-translate-y-0.5 motion-reduce:transition-none"
          >
            <ShoppingCart aria-hidden="true" strokeWidth={1.6} className="size-5" />
            Nueva venta
          </Link>
        </div>

        <ul className="enter mt-5.5 grid w-full grid-cols-2 gap-2.5 [animation-delay:.65s] sm:flex sm:w-auto sm:flex-wrap sm:justify-center sm:gap-4">
          {stats.map(({ icon: Icon, label, value, sub }) => (
            <li
              key={label}
              className="glass flex flex-col items-center gap-0.5 rounded-[14px] bg-[rgb(255_246_235/0.6)] px-3 py-2.5 text-center sm:min-w-[200px] sm:px-5.5 sm:py-3"
            >
              <span className="flex items-center gap-2 text-[13px] text-brand-ink">
                <Icon aria-hidden="true" strokeWidth={1.5} className="size-4.5 text-[#8a5a32]" />
                {label}
              </span>
              <b className="text-[22px] leading-tight font-semibold tracking-tight tabular-nums sm:text-2xl">
                {value}
              </b>
              <small className="text-xs text-muted">{sub}</small>
            </li>
          ))}
        </ul>
      </section>

      <section id="hoy" className="flex justify-center px-3.5 pb-36 sm:px-6">
        <div className="glass w-full max-w-[720px] rounded-[14px] bg-[rgb(255_246_235/0.78)] px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-serif text-[21px] font-medium text-brand-ink">Ventas de hoy</h2>
            <Link
              to="/ventas"
              className="text-sm text-brand-ink underline decoration-brand underline-offset-4"
            >
              Ver todas
            </Link>
          </div>
          {sales.isSuccess && list.length === 0 && (
            <p className="mt-3 text-muted">
              Todavía no hay ventas hoy. La primera la podés cargar vos.
            </p>
          )}
          <ol className="mt-2.5">
            {list.slice(0, 8).map((sale) => (
              <li key={sale.id} className="border-t border-brand-ink/15">
                <Link
                  to={`/ventas/${sale.id}`}
                  className="grid grid-cols-[3.4rem_1fr_auto] items-baseline gap-3 py-2.5 hover:bg-white/40"
                >
                  <time className="text-[13px] text-muted">{formatTime(sale.createdAt)}</time>
                  <span>
                    {garmentsText(sale.itemCount)}
                    {sale.channel === 'CORDOBA' && ' · Córdoba'}
                    <small className="block text-[12.5px] text-muted">
                      {methodsText(sale)}
                      {isOwner && `, ${sale.seller.name}`}
                    </small>
                  </span>
                  <b className="font-semibold tabular-nums">{money(sale.total)}</b>
                </Link>
              </li>
            ))}
          </ol>
          {isOwner && (
            <div className="mt-3 border-t border-brand-ink/15 pt-3 text-xs">
              <HealthStatus />
            </div>
          )}
        </div>
      </section>
    </>
  )
}

import { Plus } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { Link } from 'react-router'
import { useSession } from '@/features/auth/session-context'
import { useDaySummary, useSales } from '@/features/sales/api'
import { METHOD_LABEL } from '@/features/sales/labels'
import type { SaleSummary } from '@/features/sales/types'
import { formatTime, money, todayInArgentina } from '@/shared/lib/format'
import { HealthStatus } from './HealthStatus'
import { SignFallback } from './SignFallback'

// three.js pesa: se baja solo al abrir el inicio, no con el resto de la app.
const StoreSign3D = lazy(() => import('./StoreSign3D'))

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

/** "domingo, 20 de diciembre". */
const longDate = () =>
  new Intl.DateTimeFormat('es-AR', {
    timeZone: TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date())

const salesText = (n: number) => (n === 1 ? '1 venta' : `${n} ventas`)
const garmentsText = (n: number) => (n === 1 ? '1 prenda' : `${n} prendas`)
const methodsText = (s: SaleSummary) =>
  s.methods.map((m) => METHOD_LABEL[m].toLowerCase()).join(' + ')

/**
 * Inicio a pantalla completa (diseño aprobado por jazmin el 21/12, look claro): a la izquierda el saludo con
 * el nombre en dorado y "Cargar nueva venta", que es lo primero que hacen las chicas; al medio el cartel del
 * local en 3D; a la derecha cómo va el día. Más abajo, las ventas de hoy.
 */
export function HomePage() {
  const { user } = useSession()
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
  const last = list[0]

  return (
    <>
      <section className="relative grid min-h-[calc(100dvh-64px)] items-center gap-2 px-4 pt-6 pb-8 sm:px-8 md:grid-cols-[1fr_1.25fr_1fr] md:gap-6 md:pt-2">
        <div>
          <p className="text-sm text-muted first-letter:uppercase">{longDate()}</p>
          <h1 className="mt-3 text-5xl leading-[0.95] font-medium text-brand-ink lg:text-7xl">
            {greeting()},
            <span className="text-foil block py-1 pr-3 font-script text-[1.7em] leading-[0.9] font-normal">
              {user?.name}
            </span>
          </h1>
          <hr className="my-6 max-w-sm border-t border-dashed border-brand" />
          <Link
            to="/ventas/nueva"
            className="bg-gold inline-flex items-center gap-3 rounded-full py-3 pr-7 pl-3 text-lg font-medium text-brand-ink shadow-[0_0_0_4px_var(--color-bg),0_0_0_5px_rgb(201_162_74/0.5)] transition-transform active:scale-[0.97]"
          >
            <span className="grid size-8 place-items-center rounded-full border border-current">
              <Plus aria-hidden="true" strokeWidth={1.5} className="size-4" />
            </span>
            Cargar nueva venta
          </Link>
        </div>

        <Suspense fallback={<SignFallback />}>
          <StoreSign3D />
        </Suspense>

        <div>
          <p className="text-2xl leading-snug text-brand-ink lg:text-[1.7rem]">
            {summary.data ? (
              <DayText count={summary.data.salesCount} total={summary.data.total} last={last} />
            ) : (
              '…'
            )}
          </p>
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-brand-ink">
            <a
              href="#hoy"
              className="underline decoration-brand decoration-dashed underline-offset-4"
            >
              Ventas de hoy
            </a>
            <Link
              to="/stock"
              className="underline decoration-brand decoration-dashed underline-offset-4"
            >
              Ver stock
            </Link>
          </div>
          {user?.role === 'OWNER' && (
            <div className="mt-6 text-xs">
              <HealthStatus />
            </div>
          )}
        </div>
      </section>

      <section
        id="hoy"
        className="scroll-mt-20 border-t border-dashed border-nav-line px-4 py-14 sm:px-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-5xl leading-[0.95] font-medium text-brand-ink lg:text-6xl">
            Ventas
            <br />
            de hoy
          </h2>
          <p className="text-6xl leading-none font-medium text-brand-dark tabular-nums lg:text-8xl">
            {summary.data ? money(summary.data.total) : ''}
          </p>
        </div>
        {sales.isSuccess && list.length === 0 && (
          <p className="mt-10 text-lg text-muted">Todavía no hay ventas hoy.</p>
        )}
        <ul className="mt-10">
          {list.slice(0, 8).map((sale) => (
            <li key={sale.id} className="border-t border-dashed border-nav-line">
              <Link
                to={`/ventas/${sale.id}`}
                className="grid grid-cols-[3.5rem_1fr_auto] gap-4 py-4 text-lg hover:bg-white/50 sm:grid-cols-[5rem_1fr_1fr_auto]"
              >
                <span className="text-muted">{formatTime(sale.createdAt)}</span>
                <span className="text-brand-ink">
                  {garmentsText(sale.itemCount)}
                  {sale.channel === 'CORDOBA' && ' · Córdoba'}
                </span>
                <span className="hidden text-muted sm:block">
                  {sale.seller.name} · {methodsText(sale)}
                </span>
                <b className="text-right font-medium text-brand-ink">{money(sale.total)}</b>
              </Link>
            </li>
          ))}
        </ul>
        {list.length > 8 && (
          <Link
            to="/ventas"
            className="mt-4 inline-block text-brand-ink underline decoration-brand underline-offset-4"
          >
            Ver todas las de hoy
          </Link>
        )}
      </section>
    </>
  )
}

function DayText({ count, total, last }: { count: number; total: number; last?: SaleSummary }) {
  if (count === 0) return <>Todavía no hay ventas hoy. La primera la podés cargar vos.</>
  return (
    <>
      Hoy llevan <b className="font-semibold">{salesText(count)}</b> y{' '}
      <b className="font-semibold">{money(total)}</b> cobrados.
      {last && (
        <>
          {' '}
          La última la cargó {last.seller.name} a las {formatTime(last.createdAt)}.
        </>
      )}
    </>
  )
}

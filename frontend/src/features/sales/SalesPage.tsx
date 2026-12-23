import { Link, useLocation, useSearchParams } from 'react-router'
import { useSession } from '@/features/auth/session-context'
import { apiErrorMessage } from '@/shared/api/client'
import { useDownload } from '@/shared/api/download'
import { formatDateTime, formatDay, formatTime, money, todayInArgentina } from '@/shared/lib/format'
import { cn } from '@/shared/lib/utils'
import { METHOD_LABEL } from '@/shared/lib/payments'
import { useLegacySales, useSales } from './api'
import { DaySummaryCard } from './DaySummaryCard'
import { hasOtherFilters, readFilters, writeFilters } from './filters'
import { garments } from './labels'
import { LegacySales } from './LegacySales'
import { SalesFilters } from './SalesFilters'
import { alertClass, card, secondaryButton } from '@/shared/lib/styles'
import type { SaleSummary } from './types'

/**
 * /ventas (RF-21.1, RF-27, RF-39, RF-41; contratos S3 §3.3 y S4 §3.3, §3.4, §3.6): las ventas de un día o un
 * rango, con filtros, la más nueva primero, con las anuladas. Las dos ven las de todas (S4 §8 #9); el filtro
 * Vendedora y "Exportar ventas", solo la jefa. Con un solo día, arriba va el resumen "Por forma de pago".
 * Los filtros van en la URL para volver desde el detalle a lo mismo.
 */
export function SalesPage() {
  const [params, setParams] = useSearchParams()
  const { search, state } = useLocation()
  const isOwner = useSession().user?.role === 'OWNER'
  const today = todayInArgentina()
  const read = readFilters(params, today)
  // Vendedora es solo de la jefa: si la empleada llega con `?vendedora=` en la URL, no se aplica sin que lo vea.
  const filters = isOwner ? read : { ...read, sellerId: '' }
  const singleDay = filters.from === filters.to
  const isToday = singleDay && filters.from === today
  const sales = useSales(filters)
  const items = sales.data?.pages.flatMap((p) => p.items) ?? []
  const total = sales.data?.pages[0]?.total ?? 0
  const legacy = useLegacySales(filters)
  const hasLegacy = (legacy.data?.pages[0]?.total ?? 0) > 0
  const download = useDownload()
  // Al volver de anular (HU-10): el aviso, con el atajo para cargar la venta del cambio.
  const voided = (state as { voided?: number } | null)?.voided

  const title = isToday
    ? 'Ventas de hoy'
    : singleDay
      ? `Ventas del ${formatDay(filters.from)}`
      : `Ventas del ${formatDay(filters.from)} al ${formatDay(filters.to)}`
  const empty = hasOtherFilters(filters)
    ? 'No hay ventas con esos filtros.'
    : !singleDay
      ? 'No hay ventas en esas fechas.'
      : isToday
        ? 'Todavía no hay ventas hoy. Cargá una en Nueva venta.'
        : 'No hay ventas ese día.'
  // En un rango, la fecha completa; en un día, solo la hora.
  const when = (sale: SaleSummary) =>
    singleDay ? formatTime(sale.createdAt) : formatDateTime(sale.createdAt)

  return (
    <section className="flex flex-col gap-5">
      {voided && (
        <p
          role="status"
          className="rounded-xl border border-brand-line bg-brand-soft/90 p-3 text-brand-ink"
        >
          Venta #{voided} anulada. Las prendas volvieron al stock.{' '}
          <Link
            to="/ventas/nueva"
            className="font-semibold text-brand-dark underline underline-offset-2"
          >
            Cargar la venta nueva
          </Link>
        </p>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col items-start gap-3">
          <h1 className="page-title">{title}</h1>
          <Link to="/cambios/nuevo" className={cn(secondaryButton, 'inline-flex items-center')}>
            Registrar un cambio
          </Link>
        </div>
        {isOwner && (
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <button
              type="button"
              onClick={() =>
                download.mutate({
                  url: '/exports/sales.xlsx',
                  params: { from: filters.from, to: filters.to },
                })
              }
              disabled={download.isPending}
              className={secondaryButton}
            >
              {download.isPending ? 'Exportando…' : 'Exportar ventas'}
            </button>
            <p className="text-sm text-muted">Baja todas las ventas de esas fechas</p>
            {download.isError && (
              <p role="alert" className={alertClass}>
                {apiErrorMessage(download.error)}
              </p>
            )}
          </div>
        )}
      </div>

      <SalesFilters
        value={filters}
        onChange={(next) => setParams(writeFilters(next, today), { replace: true })}
        isOwner={isOwner}
      />

      {singleDay && <DaySummaryCard date={filters.from} isToday={isToday} />}

      {sales.isPending && <p className="text-muted">Cargando…</p>}
      {sales.isError && (
        <p role="alert" className={alertClass}>
          {apiErrorMessage(sales.error)}
        </p>
      )}

      {sales.data &&
        (items.length === 0 ? (
          // Un día de antes de la app solo tiene lo de la planilla: el aviso confundiría.
          hasLegacy ? null : (
            <p className="surface rounded-2xl p-6 text-center text-muted">{empty}</p>
          )
        ) : (
          <div className={cn(card, 'p-0 sm:p-0', sales.isPlaceholderData && 'opacity-60')}>
            {/* Computadora: tabla. */}
            <table className="hidden w-full md:table">
              <thead className="border-b border-brand-line/70">
                <tr className="text-left text-sm font-bold text-brand-ink">
                  <th scope="col" className="px-5 py-3.5">
                    {singleDay ? 'Hora' : 'Fecha'}
                  </th>
                  <th scope="col" className="px-5 py-3.5">
                    Vendedora
                  </th>
                  <th scope="col" className="px-5 py-3.5">
                    Detalle
                  </th>
                  <th scope="col" className="px-5 py-3.5">
                    Pago
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-right">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((sale) => (
                  <tr key={sale.id} className="border-b border-brand-line/70 last:border-0">
                    <td className="px-5 py-3.5">
                      <Link
                        to={`/ventas/${sale.id}`}
                        state={{ back: search }}
                        className="font-semibold text-brand-dark underline-offset-2 hover:underline"
                      >
                        {when(sale)}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5">{sale.seller.name}</td>
                    <td className="px-5 py-3.5">
                      <Detail sale={sale} />
                    </td>
                    <td className="px-5 py-3.5">{methods(sale)}</td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <Total sale={sale} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Celular: lista; toda la fila lleva al detalle. */}
            <ul className="divide-y divide-brand-line/60 md:hidden">
              {items.map((sale) => (
                <li key={sale.id}>
                  <Link
                    to={`/ventas/${sale.id}`}
                    state={{ back: search }}
                    className="flex justify-between gap-3 px-4 py-3.5 hover:bg-brand-soft/40"
                  >
                    <div>
                      <p className="font-semibold text-brand-ink">
                        {when(sale)} · {sale.seller.name}
                      </p>
                      <p className="text-sm text-muted">
                        <Detail sale={sale} /> · {methods(sale)}
                      </p>
                    </div>
                    <p className="shrink-0 text-right">
                      <Total sale={sale} />
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}

      {sales.data && items.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
          <p>
            Mostrando {items.length} de {total}
          </p>
          {sales.hasNextPage && (
            <button
              type="button"
              onClick={() => void sales.fetchNextPage()}
              disabled={sales.isFetchingNextPage}
              className={secondaryButton}
            >
              {sales.isFetchingNextPage ? 'Cargando…' : 'Ver más'}
            </button>
          )}
        </div>
      )}
      <LegacySales legacy={legacy} singleDay={singleDay} />
    </section>
  )
}

const methods = (sale: SaleSummary) => sale.methods.map((m) => METHOD_LABEL[m]).join(' + ')

function Detail({ sale }: { sale: SaleSummary }) {
  return (
    <>
      {garments(sale.itemCount)}
      {sale.channel === 'CORDOBA' && (
        <span className="ml-2 rounded-md bg-brand-soft px-1.5 text-xs font-bold text-brand-ink">
          Córdoba
        </span>
      )}
      {sale.status === 'VOIDED' && (
        <span className="ml-2 rounded-md bg-brand-soft px-1.5 text-xs font-bold text-brand-ink">
          Anulada
        </span>
      )}
    </>
  )
}

/** El total de una anulada va tachado: no entró esa plata. */
function Total({ sale }: { sale: SaleSummary }) {
  return (
    <span className={cn('text-brand-ink', sale.status === 'VOIDED' && 'text-muted line-through')}>
      {money(sale.total)}
    </span>
  )
}

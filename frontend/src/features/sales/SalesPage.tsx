import { Link, useLocation, useSearchParams } from 'react-router'
import { apiErrorMessage } from '@/shared/api/client'
import { formatDay, formatTime, money, todayInArgentina } from '@/shared/lib/format'
import { cn } from '@/shared/lib/utils'
import { useSalesOfDay } from './api'
import { garments, METHOD_LABEL } from './labels'
import { alertClass, card, field, secondaryButton } from './styles'
import type { SaleSummary } from './types'

const DAY = /^\d{4}-\d{2}-\d{2}$/

/**
 * /ventas (RF-21.1; contrato S3 §3.3): las ventas de un día, la más nueva primero, con las anuladas. Las dos
 * ven las de todas (§8 #9). El día va en la URL (`?fecha=`) para volver desde el detalle al mismo día.
 */
export function SalesPage() {
  const [params, setParams] = useSearchParams()
  const today = todayInArgentina()
  const raw = params.get('fecha')
  const date = raw && DAY.test(raw) ? raw : today
  const isToday = date === today
  const sales = useSalesOfDay(date)
  const items = sales.data?.pages.flatMap((p) => p.items) ?? []
  const total = sales.data?.pages[0]?.total ?? 0
  // Al volver de anular (HU-10): el aviso, con el atajo para cargar la venta del cambio.
  const voided = (useLocation().state as { voided?: number } | null)?.voided

  return (
    <section className="flex flex-col gap-5">
      {voided && (
        <p role="status" className="rounded-lg bg-brand-soft p-3 text-brand-ink">
          Venta #{voided} anulada. Las prendas volvieron al stock.{' '}
          <Link
            to="/ventas/nueva"
            className="font-semibold text-brand-dark underline underline-offset-2"
          >
            Cargar la venta nueva
          </Link>
        </p>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-bold text-brand-dark sm:text-4xl">
          {isToday ? 'Ventas de hoy' : `Ventas del ${formatDay(date)}`}
        </h1>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold text-brand-ink">Día</span>
          <input
            type="date"
            value={date}
            max={today}
            onChange={(e) => {
              const value = e.target.value
              setParams(value && value !== today ? { fecha: value } : {}, { replace: true })
            }}
            className={field}
          />
        </label>
      </div>

      {sales.isPending && <p className="text-muted">Cargando…</p>}
      {sales.isError && (
        <p role="alert" className={alertClass}>
          {apiErrorMessage(sales.error)}
        </p>
      )}

      {sales.data &&
        (items.length === 0 ? (
          <p className="rounded-2xl bg-white p-6 text-center text-muted shadow-sm">
            {isToday
              ? 'Todavía no hay ventas hoy. Cargá una en Nueva venta.'
              : 'No hay ventas ese día.'}
          </p>
        ) : (
          <div className={cn(card, 'p-0 sm:p-0', sales.isPlaceholderData && 'opacity-60')}>
            {/* Computadora: tabla. */}
            <table className="hidden w-full md:table">
              <thead className="border-b border-brand-soft">
                <tr className="text-left text-sm font-bold text-brand-ink">
                  <th scope="col" className="px-5 py-3.5">
                    Hora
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
                  <tr key={sale.id} className="border-b border-brand-soft last:border-0">
                    <td className="px-5 py-3.5">
                      <Link
                        to={`/ventas/${sale.id}`}
                        className="font-semibold text-brand-dark underline-offset-2 hover:underline"
                      >
                        {formatTime(sale.createdAt)}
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
            <ul className="divide-y divide-brand-soft md:hidden">
              {items.map((sale) => (
                <li key={sale.id}>
                  <Link
                    to={`/ventas/${sale.id}`}
                    className="flex justify-between gap-3 px-4 py-3.5 hover:bg-brand-soft/40"
                  >
                    <div>
                      <p className="font-semibold text-brand-ink">
                        {formatTime(sale.createdAt)} · {sale.seller.name}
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

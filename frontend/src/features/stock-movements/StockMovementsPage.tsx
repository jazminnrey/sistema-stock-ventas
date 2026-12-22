import { useState } from 'react'
import { useSession } from '@/features/auth/session-context'
import { apiErrorMessage } from '@/shared/api/client'
import { cn } from '@/shared/lib/utils'
import { useStockMovements } from './api'
import { EMPTY_FILTERS, type FilterState } from './filters'
import { LegacyStockCard } from './LegacyStockCard'
import { MovementFilters } from './MovementFilters'
import { MovementForm } from './MovementForm'
import { MovementsTable } from './MovementsTable'
import { alertClass, card, secondaryButton } from './styles'
import type { MovementFilters as Filters } from './types'

/**
 * /mercaderia, pestaña "Mercadería" (HU-12; contrato S4 §3.1 y §3.2), como la demo `id="v-historial"`. Las
 * dos ven el historial (tabla 4.9); solo la jefa carga ingresos y ajustes (el backend igual responde 403 a la empleada).
 */
export function StockMovementsPage() {
  const { user } = useSession()
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS)
  const movements = useStockMovements(toParams(filters))
  const items = movements.data?.pages.flatMap((p) => p.items) ?? []
  const total = movements.data?.pages[0]?.total ?? 0
  const isOwner = user?.role === 'OWNER'

  return (
    <section className="flex flex-col gap-5">
      <div>
        <h1 className="page-title">Mercadería</h1>
        <p className="mt-2 text-muted">
          Cada vez que el stock cambia queda anotado: ingresos de mercadería, ventas, señas,
          devoluciones y ajustes, con fecha, quién lo hizo y por qué. Así se sabe siempre por qué
          una prenda tiene el número que tiene.
        </p>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <div className={card}>
            <MovementFilters value={filters} onChange={setFilters} />
          </div>

          {movements.isPending && <p className="text-muted">Cargando…</p>}
          {movements.isError && (
            <p role="alert" className={alertClass}>
              {apiErrorMessage(movements.error)}
            </p>
          )}
          {movements.data && !movements.isError && (
            <div className={cn(card, 'p-0 sm:p-0')}>
              <MovementsTable items={items} dimmed={movements.isPlaceholderData} />
            </div>
          )}
          {movements.data && !movements.isError && items.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
              <p>
                Mostrando {items.length} de {total}
              </p>
              {movements.hasNextPage && (
                <button
                  type="button"
                  onClick={() => void movements.fetchNextPage()}
                  disabled={movements.isFetchingNextPage}
                  className={secondaryButton}
                >
                  {movements.isFetchingNextPage ? 'Cargando…' : 'Ver más'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* En el celular, el formulario de la jefa va arriba del historial (pedido de jazmin en HU-12); en la
            computadora, a la derecha. El cartel de la empleada queda abajo. */}
        <div className={cn(card, isOwner && 'order-first lg:order-none')}>
          {isOwner ? (
            <MovementForm />
          ) : (
            <div className="flex flex-col gap-3">
              <h2 className="font-serif text-[19px] font-semibold text-brand-ink">
                Cargar mercadería
              </h2>
              <p className="rounded-xl border border-brand-line bg-brand-soft/90 p-3 text-brand-ink">
                <b>Solo la jefa</b> carga ingresos y ajustes. Las empleadas ven el historial; sus
                ventas y señas se anotan solas.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Solo la jefa (RF-16); el backend igual responde 403 a la empleada. */}
      {isOwner && <LegacyStockCard />}
    </section>
  )
}

/** Los filtros vacíos no se mandan. */
function toParams(f: FilterState): Filters {
  return {
    productId: f.product?.id,
    type: f.type || undefined,
    channel: f.channel || undefined,
    from: f.from || undefined,
    to: f.to || undefined,
  }
}

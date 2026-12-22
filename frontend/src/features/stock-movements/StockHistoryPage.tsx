import { useState } from 'react'
import { useSession } from '@/features/auth/session-context'
import { apiErrorMessage } from '@/shared/api/client'
import { cn } from '@/shared/lib/utils'
import { useStockMovements } from './api'
import { EMPTY_FILTERS, type FilterState } from './filters'
import { LegacyStockCard } from './LegacyStockCard'
import { MovementFilters } from './MovementFilters'
import { MovementsTable } from './MovementsTable'
import { alertClass, card, secondaryButton } from './styles'
import type { MovementFilters as Filters } from './types'

/**
 * /historial, "Historial de stock" (HU-30, RF-14; contrato S4 §3.2), como la demo `id="v-historial"`. Lo ven
 * las dos con los mismos filtros (tabla 4.9). La carga de mercadería va aparte, en `LoadStockPage`.
 */
export function StockHistoryPage() {
  const { user } = useSession()
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS)
  const movements = useStockMovements(toParams(filters))
  const items = movements.data?.pages.flatMap((p) => p.items) ?? []
  const total = movements.data?.pages[0]?.total ?? 0
  const isOwner = user?.role === 'OWNER'

  return (
    <section className="flex flex-col gap-5">
      <div>
        <h1 className="page-title">Historial de stock</h1>
        <p className="mt-2 text-muted">
          Cada vez que el stock cambia queda anotado: ingresos de mercadería, ventas, señas,
          devoluciones y ajustes, con fecha, quién lo hizo y por qué. Así se sabe siempre por qué
          una prenda tiene el número que tiene.
        </p>
      </div>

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

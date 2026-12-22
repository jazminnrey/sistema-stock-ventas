import { useEffect, useState } from 'react'
import { apiErrorMessage } from '@/shared/api/client'
import { money } from '@/shared/lib/format'
import { cn } from '@/shared/lib/utils'
import { useLegacyStock } from './api'
import { LEGACY_SEASON_LABEL, LEGACY_SEASONS } from './labels'
import { alertClass, card, field, secondaryButton } from './styles'
import type { LegacySeason, LegacyStock } from './types'

/**
 * "Archivo de la planilla vieja" (HU-17; contrato S4 §3.9.1), como la demo `id="v-historial"`. Solo lectura
 * y solo para la jefa: la página no la muestra a la empleada, así tampoco pide los datos.
 */
export function LegacyStockCard() {
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [season, setSeason] = useState<LegacySeason | ''>('')

  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])

  const legacy = useLegacyStock({ q: q || undefined, season: season || undefined })
  const items = legacy.data?.pages.flatMap((p) => p.items) ?? []
  const total = legacy.data?.pages[0]?.total ?? 0
  const filtered = q !== '' || season !== ''

  return (
    <div className={cn(card, 'flex flex-col gap-4')}>
      <div>
        <h2 className="font-serif text-[19px] font-semibold text-brand-ink">
          Archivo de la planilla vieja
        </h2>
        <p className="mt-1.5 text-sm text-muted">
          Lo de 2022 a 2026 que hoy está en «ROPA STOCK» queda guardado para consultar, sin
          mezclarse con el stock nuevo. Solo lectura.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar artículo, por ejemplo CB4"
          aria-label="Buscar en el archivo"
          className={field}
        />
        <select
          value={season}
          onChange={(e) => setSeason(e.target.value as LegacySeason | '')}
          aria-label="Temporada"
          className={field}
        >
          <option value="">Todas las temporadas</option>
          {LEGACY_SEASONS.map((s) => (
            <option key={s} value={s}>
              {LEGACY_SEASON_LABEL[s]}
            </option>
          ))}
        </select>
      </div>

      {legacy.isPending && <p className="text-muted">Cargando…</p>}
      {legacy.isError && (
        <p role="alert" className={alertClass}>
          {apiErrorMessage(legacy.error)}
        </p>
      )}
      {legacy.data && !legacy.isError && items.length === 0 && (
        <p className="p-2 text-center text-muted">
          {filtered
            ? 'No hay artículos con esa búsqueda.'
            : 'Todavía no se cargó la planilla vieja.'}
        </p>
      )}
      {legacy.data && !legacy.isError && items.length > 0 && (
        <>
          <LegacyRows items={items} dimmed={legacy.isPlaceholderData} />
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
            <p>
              Mostrando {items.length} de {total}
            </p>
            {legacy.hasNextPage && (
              <button
                type="button"
                onClick={() => void legacy.fetchNextPage()}
                disabled={legacy.isFetchingNextPage}
                className={secondaryButton}
              >
                {legacy.isFetchingNextPage ? 'Cargando…' : 'Ver más'}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}

/** Celda vacía en la planilla = "—". */
const amount = (value: number | null) => value ?? '—'
const price = (value: number | null) => (value === null ? '—' : money(value))

function LegacyRows({ items, dimmed }: { items: LegacyStock[]; dimmed: boolean }) {
  return (
    <div className={cn(dimmed && 'opacity-60')}>
      {/* Computadora: tabla. */}
      <table className="hidden w-full md:table">
        <thead className="border-b border-brand-line/70">
          <tr className="text-left text-sm font-bold text-brand-ink">
            <th scope="col" className="px-3 py-3">
              Temporada
            </th>
            <th scope="col" className="px-3 py-3">
              Artículo
            </th>
            <th scope="col" className="px-3 py-3 text-right">
              Ingresaron
            </th>
            <th scope="col" className="px-3 py-3 text-right">
              Vendidas
            </th>
            <th scope="col" className="px-3 py-3 text-right">
              Precio
            </th>
            <th scope="col" className="px-3 py-3 text-right">
              Quedaron
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((r) => (
            <tr key={r.id} className="border-b border-brand-line/70 last:border-0">
              <td className="px-3 py-2.5">{LEGACY_SEASON_LABEL[r.season]}</td>
              <td className="px-3 py-2.5 text-brand-ink">{r.article}</td>
              <td className="px-3 py-2.5 text-right">{amount(r.received)}</td>
              <td className="px-3 py-2.5 text-right">{amount(r.sold)}</td>
              <td className="px-3 py-2.5 text-right whitespace-nowrap">{price(r.price)}</td>
              <td className="px-3 py-2.5 text-right">{amount(r.remaining)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Celular: lista. */}
      <ul className="divide-y divide-brand-line/60 md:hidden">
        {items.map((r) => (
          <li key={r.id} className="py-3">
            <p className="flex flex-wrap justify-between gap-x-3">
              <span className="font-semibold text-brand-ink">{r.article}</span>
              <span className="text-sm text-muted">{LEGACY_SEASON_LABEL[r.season]}</span>
            </p>
            <p className="mt-0.5 text-sm text-muted">
              Ingresaron {amount(r.received)} · Vendidas {amount(r.sold)} · Quedaron{' '}
              {amount(r.remaining)}
            </p>
            <p className="text-sm text-muted">Precio {price(r.price)}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

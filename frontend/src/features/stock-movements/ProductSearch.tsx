import { useEffect, useState } from 'react'
import { apiErrorMessage } from '@/shared/api/client'
import { cn } from '@/shared/lib/utils'
import { useProductSearch } from './api'
import { field, labelText, linkButton } from './styles'

export interface ChosenProduct {
  id: number
  code: string
  name: string
}

interface Props {
  label: string
  chosen: ChosenProduct | null
  onChoose: (product: ChosenProduct | null) => void
  /** Texto del buscador vacío. */
  placeholder?: string
}

/**
 * Buscador de prendas por nombre o código (HISTORIAS_SPRINT_4 §2.1: son unas 660, no entran en un
 * desplegable). Lo usan el filtro "Prenda" y el formulario. Solo encuentra prendas activas (S2 §3.3.1).
 */
export function ProductSearch({
  label,
  chosen,
  onChoose,
  placeholder = 'Buscá por nombre o código',
}: Props) {
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')

  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])

  const results = useProductSearch(chosen === null ? q : '')

  if (chosen) {
    return (
      <div className="flex flex-col gap-1">
        <span className={labelText}>{label}</span>
        <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-brand-line bg-white/80 px-3.5 py-2">
          <span>
            <span className="font-semibold text-brand-ink">{chosen.name}</span>{' '}
            <span className="text-sm text-muted">{chosen.code}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              onChoose(null)
              setSearch('')
              setQ('')
            }}
            className={linkButton}
          >
            Cambiar
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1">
        <span className={labelText}>{label}</span>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={placeholder}
          className={field}
        />
      </label>
      {q !== '' && (
        <div aria-live="polite">
          {results.isPending && <p className="text-sm text-muted">Buscando…</p>}
          {results.isError && (
            <p role="alert" className="text-sm text-red-700">
              {apiErrorMessage(results.error)}
            </p>
          )}
          {results.data &&
            (results.data.items.length === 0 ? (
              <p className="text-sm text-muted">No hay prendas con ese nombre o código.</p>
            ) : (
              <ul
                className={cn(
                  'divide-y divide-brand-line/60 overflow-hidden rounded-xl border border-brand-line',
                  results.isPlaceholderData && 'opacity-60',
                )}
              >
                {results.data.items.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => onChoose({ id: p.id, code: p.code, name: p.name })}
                      className="flex min-h-11 w-full flex-col bg-white/80 px-3.5 py-2.5 text-left hover:bg-brand-soft/70"
                    >
                      <span className="font-semibold text-brand-ink">{p.name}</span>
                      <span className="text-sm text-muted">{p.code}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ))}
        </div>
      )}
    </div>
  )
}

import { useEffect, useState } from 'react'
import { apiErrorMessage } from '@/shared/api/client'
import { formatDateTime, money, todayInArgentina } from '@/shared/lib/format'
import { alertClass, field, secondaryButton } from '@/shared/lib/styles'
import { cn } from '@/shared/lib/utils'
import { useCandidates } from './api'
import { candidateText, UNKNOWN_MESSAGE, variantText } from './labels'
import type { Candidate } from './types'

/** Una línea de la venta que se devuelve, con cuántas. */
export interface ReturnedLine {
  candidate: Candidate
  quantity: number
}

interface Props {
  lines: ReturnedLine[]
  onChange: (lines: ReturnedLine[]) => void
}

/**
 * Buscar la compra por prenda, clienta o día (sin buscar, las últimas) y elegir qué devuelve (CA-26.1; contrato S5 §3.2). Las que no
 * tienen cambio también se ven, con el motivo, para explicárselo a la clienta. Un cambio es de una sola venta.
 */
export function ReturnPicker({ lines, onChange }: Props) {
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  const [date, setDate] = useState('')

  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), 300)
    return () => clearTimeout(timer)
  }, [text])

  const results = useCandidates(q, date)
  const items = results.data?.pages.flatMap((p) => p.items) ?? []
  const saleId = lines[0]?.candidate.saleId

  /** Por qué no se puede sumar esta línea, además de lo que dice el backend. */
  const blocked = (c: Candidate) => {
    if (c.status !== 'ELIGIBLE' && c.status !== 'UNKNOWN') return candidateText(c)
    if (lines.some((l) => l.candidate.saleItemId === c.saleItemId)) return 'Ya la elegiste'
    if (saleId !== undefined && c.saleId !== saleId) return 'Es de otra compra'
    return null
  }

  return (
    <div className="flex flex-col gap-3">
      {lines.length > 0 && (
        <ul className="divide-y divide-brand-line/60">
          {lines.map((line) => (
            <Selected
              key={line.candidate.saleItemId}
              line={line}
              onQuantity={(quantity) =>
                onChange(lines.map((l) => (l === line ? { ...l, quantity } : l)))
              }
              onRemove={() => onChange(lines.filter((l) => l !== line))}
            />
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-2.5">
        <label className="flex flex-[2_1_200px] flex-col gap-1">
          <span className="text-sm font-semibold text-brand-ink">Prenda o clienta</span>
          <input
            type="search"
            autoComplete="off"
            maxLength={80}
            placeholder="Ej.: remera negra"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className={field}
          />
        </label>
        <label className="flex flex-[1_1_150px] flex-col gap-1">
          <span className="text-sm font-semibold text-brand-ink">Día de la compra</span>
          <input
            type="date"
            max={todayInArgentina()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={field}
          />
        </label>
      </div>
      <p className="text-sm text-muted">
        {q === '' && date === ''
          ? 'Estas son las últimas ventas. Escribí qué compró o elegí el día para achicar la lista.'
          : 'La clienta figura solo en las compras a cuenta o con seña.'}
      </p>

      <div aria-live="polite" className="flex flex-col gap-3">
        {results.isPending && <p className="text-sm text-muted">Buscando…</p>}
        {results.isError && (
          <p role="alert" className={alertClass}>
            {apiErrorMessage(results.error)}
          </p>
        )}
        {results.data &&
          (items.length === 0 ? (
            <p className="text-sm text-muted">
              {q === '' && date === ''
                ? 'Todavía no hay ventas del local.'
                : 'No hay ventas del local con esa búsqueda.'}
            </p>
          ) : (
            <ul
              className={cn(
                'divide-y divide-brand-line/60 overflow-hidden rounded-xl border border-brand-line',
                results.isPlaceholderData && 'opacity-60',
              )}
            >
              {items.map((c) => {
                const reason = blocked(c)
                return (
                  <li
                    key={c.saleItemId}
                    className="flex items-center justify-between gap-3 bg-white/80 px-3.5 py-2.5"
                  >
                    <div>
                      <p className="font-semibold text-brand-ink">
                        {c.variant.product.name} · {variantText(c.variant)}
                      </p>
                      <p className="text-sm text-muted">
                        {formatDateTime(c.createdAt)} ·{' '}
                        <span className="whitespace-nowrap">{c.variant.product.code}</span>
                      </p>
                      <p className="text-sm text-muted">
                        {c.customerName && `${c.customerName} · `}Llevó {c.quantity}
                        {c.remainingQuantity > 0 &&
                          c.remainingQuantity < c.quantity &&
                          ` (${c.remainingQuantity} sin cambiar)`}{' '}
                        · {money(c.unitPrice)} c/u
                      </p>
                      <p
                        className={cn(
                          'text-sm',
                          reason ? 'font-semibold text-[#8a2f1f]' : 'text-brand-ink',
                        )}
                      >
                        {reason ?? candidateText(c)}
                      </p>
                    </div>
                    {!reason && (
                      <button
                        type="button"
                        aria-label={`Elegir ${c.variant.product.name}, ${variantText(c.variant)}, del ${formatDateTime(c.createdAt)}`}
                        onClick={() => {
                          onChange([...lines, { candidate: c, quantity: 1 }])
                          setText('')
                          setQ('')
                        }}
                        className={cn(secondaryButton, 'shrink-0')}
                      >
                        Elegir
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          ))}
        {results.hasNextPage && (
          <button
            type="button"
            onClick={() => void results.fetchNextPage()}
            disabled={results.isFetchingNextPage}
            className={secondaryButton}
          >
            {results.isFetchingNextPage ? 'Cargando…' : 'Ver más'}
          </button>
        )}
      </div>
    </div>
  )
}

function Selected({
  line: { candidate: c, quantity },
  onQuantity,
  onRemove,
}: {
  line: ReturnedLine
  onQuantity: (quantity: number) => void
  onRemove: () => void
}) {
  const name = `${c.variant.product.name}, ${variantText(c.variant)}`
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-brand-ink">{c.variant.product.name}</p>
          <p className="text-sm text-muted">
            {variantText(c.variant)} · {money(c.unitPrice)} c/u · Venta #{c.saleId}
          </p>
        </div>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Quitar ${name}`}
          className="min-h-11 shrink-0 rounded-xl px-3 font-semibold text-brand-dark hover:bg-brand-soft"
        >
          Quitar
        </button>
      </div>
      {c.remainingQuantity > 1 && (
        <label className="flex items-center gap-2 text-sm text-brand-ink">
          ¿Cuántas devuelve?
          <select
            value={quantity}
            onChange={(e) => onQuantity(Number(e.target.value))}
            className={cn(field, 'w-24')}
          >
            {Array.from({ length: c.remainingQuantity }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}
      {c.status === 'UNKNOWN' && <p className={alertClass}>{UNKNOWN_MESSAGE}</p>}
    </li>
  )
}

import { useState } from 'react'
import { useStoreCredit, useStoreCredits } from '@/features/exchanges/api'
import { apiErrorMessage } from '@/shared/api/client'
import { formatDay, money } from '@/shared/lib/format'
import { alertClass, field, secondaryButton } from '@/shared/lib/styles'
import { useDebounced } from '@/shared/lib/use-debounced'

interface Props {
  /** El saldo elegido, o `null`. */
  creditId: number | null
  onChange: (creditId: number | null) => void
}

const quietButton =
  'min-h-11 shrink-0 rounded-xl px-3 font-semibold text-brand-dark hover:bg-brand-soft'

/**
 * Pagar con un saldo a favor (RF-48; contrato S5 §7): se busca por el nombre de la clienta y solo aparecen los
 * que se pueden usar hoy. Cuánto cubre lo calcula el backend en el preview.
 */
export function StoreCreditPicker({ creditId, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const q = useDebounced(text.trim())
  const chosen = useStoreCredit(creditId === null ? '' : String(creditId))
  const list = useStoreCredits(open ? q : '', true)
  const credits = list.data?.pages.flatMap((p) => p.items) ?? []

  if (creditId !== null) {
    const c = chosen.data
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-brand-line bg-brand-soft/70 p-3">
        <div className="min-w-0 text-brand-ink">
          <p className="font-semibold">Saldo a favor{c && ` de ${c.holderName}`}</p>
          {c && (
            <p className="text-sm">
              Tiene {money(c.availableAmount)} · vence el {formatDay(c.expiresOn)}
            </p>
          )}
          {chosen.isError && <p className="text-sm">{apiErrorMessage(chosen.error)}</p>}
        </div>
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label="Quitar el saldo a favor"
          className={quietButton}
        >
          Quitar
        </button>
      </div>
    )
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={secondaryButton}>
        Usar saldo a favor
      </button>
    )
  }

  function close() {
    setOpen(false)
    setText('')
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-brand-line bg-white/50 p-3">
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-sm font-semibold text-brand-ink">
            ¿De quién es el saldo a favor?
          </span>
          <input
            autoFocus
            type="search"
            autoComplete="off"
            placeholder="Nombre de la clienta"
            maxLength={80}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className={field}
          />
        </label>
        <button type="button" onClick={close} className={quietButton}>
          Cancelar
        </button>
      </div>
      {q !== '' && (
        <div aria-live="polite" className="flex flex-col gap-2">
          {list.isPending && <p className="text-muted">Buscando…</p>}
          {list.isError && (
            <p role="alert" className={alertClass}>
              {apiErrorMessage(list.error)}
            </p>
          )}
          {list.data && credits.length === 0 && (
            <p className="text-muted">No hay saldos para usar con ese nombre.</p>
          )}
          {credits.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                onChange(c.id)
                close()
              }}
              className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-brand-line bg-white/75 px-3 py-2 text-left text-brand-ink hover:border-brand hover:bg-brand-soft"
            >
              <span className="min-w-0">
                <span className="block font-semibold">{c.holderName}</span>
                <span className="block text-sm text-muted">Vence el {formatDay(c.expiresOn)}</span>
              </span>
              <span className="font-bold whitespace-nowrap">{money(c.availableAmount)}</span>
            </button>
          ))}
          {list.hasNextPage && (
            <button
              type="button"
              onClick={() => void list.fetchNextPage()}
              disabled={list.isFetchingNextPage}
              className={secondaryButton}
            >
              {list.isFetchingNextPage ? 'Cargando…' : 'Ver más'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

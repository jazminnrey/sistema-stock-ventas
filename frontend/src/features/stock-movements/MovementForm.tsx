import { useState } from 'react'
import { Link } from 'react-router'
import type { Variant } from '@/shared/api/catalog'
import { apiErrorCode, apiErrorMessage } from '@/shared/api/client'
import { useCreateStockMovement, useProduct } from './api'
import { MOVEMENT_OPTIONS, type MovementOption, signed, sizeAndColor } from './labels'
import { type ChosenProduct, ProductSearch } from './ProductSearch'
import { alertClass, field, labelText, linkButton, primaryButton, secondaryButton } from './styles'
import type { StockMovement } from './types'

/** Una línea ya sumada a la lista, antes de guardar. */
interface Line {
  variantId: number
  label: string
  quantity: number
}

/** Mismas reglas que el backend (contrato S4 §3.1): la cantidad va sin signo y el signo lo pone el movimiento. */
const QUANTITY_MESSAGE = 'La cantidad tiene que ser un entero de 1 a 999'
const REASON_MESSAGE = 'Escribí el motivo'

/**
 * Formulario de "Cargar mercadería" (RF-13, solo la jefa). Como la demo, con lo que aprobó jazmin (§2.1): el
 * ajuste puede sumar o restar, y se pueden sumar varios talles de la misma prenda antes de guardar. Si el
 * stock alcanza lo decide el backend (409 `INSUFFICIENT_STOCK`).
 */
export function MovementForm() {
  const [option, setOption] = useState<MovementOption>(MOVEMENT_OPTIONS[0])
  const [product, setProduct] = useState<ChosenProduct | null>(null)
  const [variantId, setVariantId] = useState<number | null>(null)
  const [quantity, setQuantity] = useState('1')
  const [lines, setLines] = useState<Line[]>([])
  const [reason, setReason] = useState<string>(MOVEMENT_OPTIONS[0].reason)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  // Al guardar, el buscador vuelve a empezar vacío (se monta de nuevo).
  const [searchKey, setSearchKey] = useState(0)

  const detail = useProduct(product?.id ?? null)
  const create = useCreateStockMovement()

  const inList = (id: number) => lines.some((l) => l.variantId === id)
  const variants = detail.data?.variants.filter((v) => v.active) ?? []
  const free = variants.filter((v) => !inList(v.id))
  const selected = free.find((v) => v.id === variantId) ?? free[0]

  function chooseOption(key: string) {
    const next = MOVEMENT_OPTIONS.find((o) => o.key === key) ?? MOVEMENT_OPTIONS[0]
    // El motivo propuesto cambia con el movimiento, salvo que la jefa ya haya escrito otro.
    if (reason.trim() === option.reason) setReason(next.reason)
    setOption(next)
    setError(null)
  }

  function chooseProduct(p: ChosenProduct | null) {
    // La lista es de una sola prenda (§2.1): al cambiar de prenda, se vacía.
    setProduct(p)
    setVariantId(null)
    setLines([])
    setQuantity('1')
    setError(null)
  }

  /** La línea que está elegida en Talle y Cantidad, o el error que corresponde. */
  function currentLine(): Line | string {
    if (!selected) return 'Elegí la prenda y el talle'
    const n = Number(quantity.trim())
    if (!/^\d+$/.test(quantity.trim()) || n < 1 || n > 999) return QUANTITY_MESSAGE
    return {
      variantId: selected.id,
      label: sizeAndColor(selected.size.label, selected.color),
      quantity: n,
    }
  }

  function add() {
    const line = currentLine()
    if (typeof line === 'string') {
      setError(line)
      return
    }
    setLines([...lines, line])
    setVariantId(null)
    setQuantity('1')
    setError(null)
  }

  function save() {
    setSaved(null)
    let toSave = lines
    // Sin líneas en la lista, se guarda lo que está elegido (como en la demo, de a un talle).
    if (toSave.length === 0) {
      const line = currentLine()
      if (typeof line === 'string') {
        setError(line)
        return
      }
      toSave = [line]
    }
    const trimmed = reason.trim()
    if (trimmed === '') {
      setError(REASON_MESSAGE)
      return
    }
    setError(null)
    create.mutate(
      {
        type: option.type,
        reason: trimmed,
        items: toSave.map((l) => ({ variantId: l.variantId, quantity: option.sign * l.quantity })),
      },
      {
        onSuccess: (movements) => {
          setSaved(savedMessage(movements))
          setSearchKey((k) => k + 1)
          setProduct(null)
          setVariantId(null)
          setLines([])
          setQuantity('1')
          setReason(option.reason)
        },
        onError: (e) => {
          // El stock que muestra el talle quedó viejo: se vuelve a pedir la prenda.
          const code = apiErrorCode(e)
          if (code === 'INSUFFICIENT_STOCK' || code === 'VARIANT_NOT_AVAILABLE') {
            void detail.refetch()
          }
        },
      },
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {saved && (
        <p
          role="status"
          className="rounded-xl border border-brand-line bg-brand-soft/90 p-3 text-brand-ink"
        >
          {saved}{' '}
          <Link
            to="/historial"
            className="font-semibold text-brand-dark underline underline-offset-2"
          >
            Ver en el historial
          </Link>
        </p>
      )}

      <label className="flex flex-col gap-1">
        <span className={labelText}>Movimiento</span>
        <select value={option.key} onChange={(e) => chooseOption(e.target.value)} className={field}>
          {MOVEMENT_OPTIONS.map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
            </option>
          ))}
        </select>
      </label>

      <ProductSearch key={searchKey} label="Prenda" chosen={product} onChoose={chooseProduct} />

      {product && (
        <>
          {detail.isPending && <p className="text-sm text-muted">Cargando…</p>}
          {detail.isError && (
            <p role="alert" className="text-sm text-red-700">
              {apiErrorMessage(detail.error)}
            </p>
          )}
          {detail.data && variants.length === 0 && (
            <p className="text-sm text-muted">Esta prenda no tiene talles activos.</p>
          )}
          {detail.data && free.length > 0 && (
            <div className="flex flex-wrap items-end gap-2.5">
              <label className="flex flex-[2_1_160px] flex-col gap-1">
                <span className={labelText}>Talle</span>
                <select
                  value={selected?.id ?? ''}
                  onChange={(e) => {
                    setVariantId(Number(e.target.value))
                    setError(null)
                  }}
                  className={field}
                >
                  {free.map((v) => (
                    <option key={v.id} value={v.id}>
                      {variantLabel(v)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-[1_1_90px] flex-col gap-1">
                <span className={labelText}>Cantidad</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={999}
                  value={quantity}
                  onChange={(e) => {
                    setQuantity(e.target.value)
                    setError(null)
                  }}
                  className={field}
                />
              </label>
              <button type="button" onClick={add} className={secondaryButton}>
                Sumar a la lista
              </button>
            </div>
          )}
        </>
      )}

      {lines.length > 0 && (
        <ul className="divide-y divide-brand-line/60 rounded-xl border border-brand-line bg-white/55">
          {lines.map((l) => (
            <li key={l.variantId} className="flex items-center justify-between gap-3 px-3.5 py-2">
              <span className="text-brand-ink">
                {l.label}: <span className="font-semibold">{signed(option.sign * l.quantity)}</span>
              </span>
              <button
                type="button"
                onClick={() => setLines(lines.filter((x) => x.variantId !== l.variantId))}
                className={linkButton}
              >
                Quitar
              </button>
            </li>
          ))}
        </ul>
      )}

      <label className="flex flex-col gap-1">
        <span className={labelText}>Motivo</span>
        <input
          value={reason}
          maxLength={200}
          onChange={(e) => {
            setReason(e.target.value)
            setError(null)
          }}
          placeholder="Ej.: compra a proveedor"
          className={field}
        />
      </label>

      {(error || create.isError) && (
        <p role="alert" className={alertClass}>
          {error ?? apiErrorMessage(create.error)}
        </p>
      )}

      <button type="button" onClick={save} disabled={create.isPending} className={primaryButton}>
        {create.isPending ? 'Guardando…' : 'Guardar movimiento'}
      </button>
    </div>
  )
}

/** "M · Negro (quedan 2)" (decisión de jazmin en HU-12). El número es el stock que manda el backend. */
const variantLabel = (v: Variant) => `${sizeAndColor(v.size.label, v.color)} (quedan ${v.stock})`

/** "Guardado: +3 Remera (M), +4 Remera (L)." con lo que devolvió el backend. */
function savedMessage(movements: StockMovement[]) {
  const parts = movements.map(
    (m) =>
      `${signed(m.quantity)} ${m.product.name} (${sizeAndColor(m.variant.size.label, m.variant.color)})`,
  )
  return `Guardado: ${parts.join(', ')}.`
}

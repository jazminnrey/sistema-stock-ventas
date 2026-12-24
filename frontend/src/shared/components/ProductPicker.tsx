import { useEffect, useId, useState } from 'react'
import { useProduct, useProductSearch, type Variant } from '@/shared/api/catalog'
import { apiErrorMessage } from '@/shared/api/client'
import { money, quantityPricesText } from '@/shared/lib/format'
import { sizeAndColor } from '@/shared/lib/payments'
import { field, secondaryButton } from '@/shared/lib/styles'
import { cn } from '@/shared/lib/utils'

/** Una línea del carrito, con lo que hace falta para mostrarla antes de que llegue el preview. */
export interface CartLine {
  variantId: number
  quantity: number
  productName: string
  sizeLabel: string
  color: string
  promo: boolean
  /** "Solo contado": con ella en el carrito no se ofrecen crédito, seña, a cuenta ni a prueba (S4 §3.11.1). */
  cashOnly: boolean
  /** Tiene precios por cantidad: el carrito muestra el total de la línea (HU-29, decisión de jazmin). */
  hasQuantityPrices: boolean
}

interface Props {
  cart: CartLine[]
  onAdd: (line: CartLine) => void
  /** Para una prenda que se devuelve (HU-26): se elige cualquier talle, también los agotados. */
  reservation?: boolean
  ignoreStock?: boolean
}

const QUANTITY_MESSAGE = 'La cantidad tiene que ser un entero de 1 a 999'

/**
 * Buscar la prenda por nombre o código, elegir talle y cantidad, y sumarla al carrito (RF-21, RF-22).
 * Los talles muestran cuántas quedan descontando lo que ya está en el carrito; los agotados no se eligen.
 * El backend igual revisa el stock al vender.
 */
export function ProductPicker({ cart, onAdd, reservation = false, ignoreStock = false }: Props) {
  const errorId = useId()
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [productId, setProductId] = useState<number | null>(null)
  const [variantId, setVariantId] = useState<number | null>(null)
  const [quantity, setQuantity] = useState('1')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])

  const results = useProductSearch(productId === null ? q : '')
  const product = useProduct(productId)

  const inCart = (id: number) => cart.find((line) => line.variantId === id)?.quantity ?? 0
  const left = (v: Variant) => (ignoreStock ? Infinity : v.stock - inCart(v.id))
  const variants = product.data?.variants.filter((v) => v.active) ?? []
  const selected =
    variants.find((v) => v.id === variantId && left(v) > 0) ??
    variants.find((v) => left(v) > 0) ??
    variants[0]
  const soldOut = variants.every((v) => v.stock === 0)

  function choose(id: number) {
    setProductId(id)
    setVariantId(null)
    setQuantity('1')
    setError(null)
    setSearch('')
    setQ('')
  }

  function add() {
    if (!product.data || !selected) return
    const n = Number(quantity)
    if (!/^\d+$/.test(quantity.trim()) || n < 1 || n > 999) {
      setError(QUANTITY_MESSAGE)
      return
    }
    const label = sizeAndColor(selected.size.label, selected.color)
    if (n > left(selected)) {
      setError(`Solo quedan ${left(selected)} en talle ${label}.`)
      return
    }
    onAdd({
      variantId: selected.id,
      quantity: n,
      productName: product.data.name,
      sizeLabel: selected.size.label,
      color: selected.color,
      promo: product.data.promoPrice !== null,
      cashOnly: product.data.cashOnly,
      hasQuantityPrices: product.data.quantityPrices.length > 0,
    })
    setQuantity('1')
    setError(null)
  }

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1">
        <span className="text-sm font-semibold text-brand-ink">Prenda</span>
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setProductId(null)
          }}
          placeholder="Buscá por nombre o código"
          className={field}
        />
      </label>

      {productId === null && q !== '' && (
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
                      onClick={() => choose(p.id)}
                      className="flex min-h-11 w-full items-center justify-between gap-3 bg-white/80 px-3.5 py-2.5 text-left hover:bg-brand-soft/70"
                    >
                      <span>
                        <span className="font-semibold text-brand-ink">{p.name}</span>
                        <span className="block text-sm text-muted">
                          {p.code}
                          {p.totalStock === 0 && !ignoreStock && ' · Agotada'}
                        </span>
                      </span>
                      <span className="shrink-0 text-right text-brand-ink">
                        {!reservation && p.promoPrice !== null ? (
                          <>
                            {money(p.promoPrice)} <span className="text-sm">(promo)</span>
                          </>
                        ) : (
                          money(p.cashPrice)
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ))}
        </div>
      )}

      {productId !== null && (
        <div className="flex flex-col gap-3 rounded-xl border border-brand-line bg-white/50 p-3">
          {product.isPending && <p className="text-sm text-muted">Cargando…</p>}
          {product.isError && (
            <p role="alert" className="text-sm text-red-700">
              {apiErrorMessage(product.error)}
            </p>
          )}
          {product.data && (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-brand-ink">{product.data.name}</p>
                  <p className="text-sm text-muted">
                    {product.data.code} ·{' '}
                    {!reservation && product.data.promoPrice !== null
                      ? `${money(product.data.promoPrice)} (promo)`
                      : money(product.data.cashPrice)}
                  </p>
                  {!reservation && product.data.quantityPrices.length > 0 && (
                    <p className="text-sm text-muted">
                      {quantityPricesText(product.data.quantityPrices)}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setProductId(null)}
                  className="shrink-0 rounded-lg px-2 py-1 text-sm font-semibold text-brand-dark underline-offset-2 hover:underline"
                >
                  Cambiar
                </button>
              </div>

              {variants.length > 0 && (
                <div className="flex flex-wrap items-end gap-2.5">
                  <label className="flex flex-[2_1_160px] flex-col gap-1">
                    <span className="text-sm font-semibold text-brand-ink">Talle</span>
                    <select
                      value={selected?.id ?? ''}
                      onChange={(e) => {
                        setVariantId(Number(e.target.value))
                        setError(null)
                      }}
                      className={field}
                    >
                      {variants.map((v) => (
                        <option key={v.id} value={v.id} disabled={left(v) <= 0}>
                          {sizeAndColor(v.size.label, v.color)}
                          {!ignoreStock && ` (${Math.max(left(v), 0)})`}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-[1_1_90px] flex-col gap-1">
                    <span className="text-sm font-semibold text-brand-ink">Cantidad</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={selected && !ignoreStock ? Math.max(left(selected), 1) : undefined}
                      value={quantity}
                      onChange={(e) => {
                        setQuantity(e.target.value)
                        setError(null)
                      }}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? errorId : undefined}
                      className={field}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={add}
                    disabled={!selected || left(selected) <= 0}
                    className={cn(secondaryButton, 'flex-[1_1_100px]')}
                  >
                    Agregar
                  </button>
                </div>
              )}
              {error && (
                <p id={errorId} role="alert" className="text-sm text-red-700">
                  {error}
                </p>
              )}
              {!ignoreStock && (
                <p className="text-sm text-muted">
                  {soldOut || !selected
                    ? 'Esta prenda está agotada en todos los talles.'
                    : `Quedan ${Math.max(left(selected), 0)} en talle ${sizeAndColor(selected.size.label, selected.color)}.`}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}

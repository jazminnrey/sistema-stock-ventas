import { useMemo, useState } from 'react'
import { apiErrorMessage } from '@/shared/api/client'
import { money } from '@/shared/lib/format'
import { cn } from '@/shared/lib/utils'
import { useCreateSale, usePreview } from './api'
import {
  INSTALLMENTS,
  type Installments,
  creditText,
  installmentsText,
  METHOD_LABEL,
  METHODS,
  priceListOf,
  sizeAndColor,
} from './labels'
import { type CartLine, ProductPicker } from './ProductPicker'
import { alertClass, card, primaryButton } from './styles'
import type { PaymentMethod } from './types'

/**
 * /ventas/nueva (RF-21, RF-22; contrato S3 §3.1 y §3.2). En 3 pasos (RNF-01): elegir prendas, elegir el pago
 * y confirmar. Precios y total los calcula el backend con el preview; la pantalla no hace cuentas.
 */
export function NewSalePage() {
  const [cart, setCart] = useState<CartLine[]>([])
  const [method, setMethod] = useState<PaymentMethod>('CASH')
  // Con crédito, 1 cuota de entrada para no sumar un paso (decisión de jazmin).
  const [installments, setInstallments] = useState<Installments>(1)
  const isCredit = method === 'CREDIT'
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const items = useMemo(
    () => cart.map(({ variantId, quantity }) => ({ variantId, quantity })),
    [cart],
  )
  const preview = usePreview(items, priceListOf(method), isCredit ? installments : undefined)
  const createSale = useCreateSale()
  const ready = cart.length > 0 && preview.isSuccess && !preview.isFetching

  function add(line: CartLine) {
    setNotice(null)
    setError(null)
    setCart((current) => {
      const existing = current.find((c) => c.variantId === line.variantId)
      if (!existing) return [...current, line]
      return current.map((c) =>
        c === existing ? { ...c, quantity: c.quantity + line.quantity } : c,
      )
    })
  }

  function remove(variantId: number) {
    setError(null)
    setCart((current) => current.filter((c) => c.variantId !== variantId))
  }

  function confirm() {
    if (!ready) return
    setNotice(null)
    setError(null)
    createSale.mutate(
      {
        items,
        payments: [{ method, amount: preview.data.total, ...(isCredit && { installments }) }],
      },
      {
        onSuccess: (sale) => {
          const n = sale.items.reduce((acc, item) => acc + item.quantity, 0)
          setCart([])
          setNotice(
            `Venta registrada: ${money(sale.total)}. ${
              n > 1 ? `Se descontaron ${n} prendas` : 'Se descontó 1 prenda'
            } del stock.`,
          )
        },
        // Si otra vendió antes (INSUFFICIENT_STOCK) o cambió un precio, el stock y el preview se
        // vuelven a pedir solos (useCreateSale invalida las consultas).
        onError: (e) => setError(apiErrorMessage(e)),
      },
    )
  }

  const priceOf = (variantId: number) =>
    preview.data?.items.find((item) => item.variantId === variantId)

  return (
    <section className="flex flex-col gap-5">
      <div>
        <h1 className="text-3xl font-bold text-brand-dark sm:text-4xl">Nueva venta</h1>
        <p className="mt-2 text-muted">Elegí la prenda y el talle, sumala al carrito y cobrá.</p>
      </div>

      {notice && (
        <p role="status" className="rounded-lg bg-brand-soft p-3 text-brand-ink">
          {notice}
        </p>
      )}

      <div className="grid items-start gap-5 md:grid-cols-2">
        <div className={cn(card, 'flex flex-col gap-4')}>
          <ProductPicker cart={cart} onAdd={add} />

          <div>
            <h2 className="text-lg font-bold text-brand-ink">Carrito</h2>
            {cart.length === 0 ? (
              <p className="mt-2 rounded-xl bg-bg p-4 text-center text-muted">
                Todavía no agregaste prendas.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-brand-soft">
                {cart.map((line) => {
                  const price = priceOf(line.variantId)
                  return (
                    <li
                      key={line.variantId}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div>
                        <p className="text-brand-ink">
                          {line.quantity} × {line.productName}
                        </p>
                        <p className="text-sm text-muted">
                          Talle {sizeAndColor(line.sizeLabel, line.color)}
                          {price && ` · ${money(price.unitPrice)} c/u`}
                          {/* Con crédito se cobra el precio tarjeta, no la promo (§8 #3). */}
                          {line.promo && !isCredit && ' (promo)'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => remove(line.variantId)}
                        aria-label={`Quitar ${line.productName} talle ${sizeAndColor(line.sizeLabel, line.color)}`}
                        className="min-h-11 shrink-0 rounded-xl px-3 font-semibold text-brand-dark hover:bg-brand-soft"
                      >
                        Quitar
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>

        <div className={cn(card, 'flex flex-col gap-4')}>
          <h2 className="text-lg font-bold text-brand-ink">Forma de pago</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {METHODS.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={method === m}
                onClick={() => {
                  setMethod(m)
                  setError(null)
                }}
                className={optionClass(method === m)}
              >
                {METHOD_LABEL[m]}
              </button>
            ))}
          </div>

          {isCredit && (
            <div role="group" aria-labelledby="sale-installments" className="flex flex-col gap-2">
              <p id="sale-installments" className="text-sm font-semibold text-brand-ink">
                Cuotas
              </p>
              <div className="grid grid-cols-3 gap-2">
                {INSTALLMENTS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={installments === n}
                    onClick={() => setInstallments(n)}
                    className={optionClass(installments === n)}
                  >
                    {installmentsText(n)}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div aria-live="polite" className="flex flex-col gap-2 border-t border-brand-soft pt-4">
            {cart.length === 0 ? (
              <p className="text-muted">El total aparece cuando agregás prendas.</p>
            ) : preview.isError ? (
              <p role="alert" className={alertClass}>
                {apiErrorMessage(preview.error)}
              </p>
            ) : !preview.data ? (
              <p className="text-muted">Calculando…</p>
            ) : (
              <div className={cn('flex flex-col gap-1', preview.isFetching && 'opacity-60')}>
                <p className="flex justify-between gap-3 text-brand-ink">
                  <span>{isCredit ? creditText(installments) : METHOD_LABEL[method]}</span>
                  {/* Con crédito, al lado va el valor de cada cuota (lo calcula el backend, §8 #14). */}
                  <span className="whitespace-nowrap">
                    {money(preview.data.installmentAmount ?? preview.data.total)}
                  </span>
                </p>
                <p className="flex justify-between gap-3 text-xl font-bold text-brand-ink">
                  <span>Total</span>
                  <span className="whitespace-nowrap">{money(preview.data.total)}</span>
                </p>
              </div>
            )}
          </div>

          {/* Si el resumen ya muestra el mismo problema (por ejemplo, otra vendió antes y ya no alcanza),
              no se repite acá. */}
          {error && !preview.isError && (
            <p role="alert" className={alertClass}>
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={confirm}
            disabled={!ready || createSale.isPending}
            className={cn(primaryButton, 'w-full')}
          >
            {createSale.isPending ? 'Guardando…' : 'Confirmar venta'}
          </button>
        </div>
      </div>
    </section>
  )
}

/** Botón de una opción (medio de pago o cuotas): dorado si está elegido. */
const optionClass = (selected: boolean) =>
  cn(
    'min-h-11 rounded-xl border px-3 py-2 font-semibold',
    selected
      ? 'border-brand bg-gold text-brand-ink shadow-sm'
      : 'border-brand-soft bg-white text-brand-ink hover:bg-brand-soft',
  )

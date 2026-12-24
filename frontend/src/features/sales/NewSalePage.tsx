import { useCash } from '@/features/cash/api'
import { BookingPanel } from '@/features/reservations/BookingPanel'
import { useReservationsEnabled, type Kind } from '@/features/reservations/api'
import type { CreateSaleBody } from './types'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { apiErrorCode, apiErrorMessage } from '@/shared/api/client'
import { formatDay, money } from '@/shared/lib/format'
import { cn } from '@/shared/lib/utils'
import {
  creditText,
  METHOD_LABEL,
  sizeAndColor,
  type SalePaymentInput,
} from '@/shared/lib/payments'
import { useCreateSale, usePreview } from './api'
import { fromApi, toApi, toCents } from '@/shared/lib/money-input'
import { type PaymentRow, PaymentPicker } from '@/shared/components/PaymentPicker'
import { type CartLine, ProductPicker } from '@/shared/components/ProductPicker'
import { alertClass, card, field, optionClass, primaryButton } from '@/shared/lib/styles'
import { StoreCreditPicker } from './StoreCreditPicker'
import type { SaleChannel } from './types'

/**
 * /ventas/nueva (RF-21 a RF-24; contrato S3 §3.1 y §3.2). En 3 pasos (RNF-01): elegir prendas, elegir el pago
 * y confirmar. Precios y total los calcula el backend con el preview; la pantalla no hace cuentas.
 */
export function NewSalePage() {
  const cash = useCash()
  const [retry, setRetry] = useState<CreateSaleBody | null>(null)
  const [cart, setCart] = useState<CartLine[]>([])
  // Con crédito, 1 cuota de entrada para no sumar un paso (decisión de jazmin).
  const [rows, setRows] = useState<PaymentRow[]>([{ method: 'CASH', amount: '', installments: 1 }])
  const mixed = rows.length > 1
  const credit = rows.find((row) => row.method === 'CREDIT')
  // Con un pago con crédito, toda la venta va a precio tarjeta (§8 #7). Solo se elige la lista.
  const isCredit = credit !== undefined
  // RF-26: las ventas de Córdoba salen del mismo stock y se marcan (contrato S3 §3.2, §8 #13).
  const [channel, setChannel] = useState<SaleChannel>('STORE')
  const [notes, setNotes] = useState('')
  // Saldo a favor (contrato S5 §7). Desde Cambios llega elegido en la dirección, con `?saldo=`.
  const [params, setParams] = useSearchParams()
  const linkedCredit = Number(params.get('saldo'))
  const creditId = Number.isInteger(linkedCredit) && linkedCredit > 0 ? linkedCredit : null
  const setCreditId = (id: number | null) =>
    setParams(id === null ? {} : { saldo: String(id) }, { replace: true })
  const reservations = useReservationsEnabled()
  const [mode, setMode] = useState<'SALE' | Kind>('SALE')
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const items = useMemo(
    () => cart.map(({ variantId, quantity }) => ({ variantId, quantity })),
    [cart],
  )
  // En un pago mixto, la cuota es de lo que va con crédito: hasta que el monto esté bien escrito no se pide.
  const creditCents = credit && mixed ? toCents(credit.amount) : null
  const creditQuery = !credit
    ? undefined
    : !mixed
      ? { installments: credit.installments }
      : creditCents !== null && creditCents > 0n
        ? { installments: credit.installments, creditAmount: toApi(creditCents) }
        : undefined
  const preview = usePreview(items, isCredit ? 'CARD' : 'CASH', creditQuery, creditId ?? undefined)
  const createSale = useCreateSale()

  // "Falta cobrar" (pago mixto): ayuda mientras se escribe, en centavos exactos. Lo que vale es lo que
  // responde el backend (excepción aprobada en HU-09).
  // Con saldo a favor, se cobra lo que el saldo no cubre.
  const due = preview.data ? (preview.data.amountDue ?? preview.data.total) : null
  const totalCents = due === null ? null : fromApi(due)
  const usedCredit = creditId === null ? null : (preview.data?.storeCredit ?? null)
  const covered = usedCredit !== null && due === 0
  const amounts = rows.map((row) => toCents(row.amount))
  const amountsOk = amounts.every((cents) => cents !== null && cents > 0n)
  const remaining =
    totalCents === null || !amountsOk
      ? null
      : totalCents - amounts.reduce<bigint>((acc, cents) => acc + (cents ?? 0n), 0n)

  const ready =
    cart.length > 0 &&
    preview.isSuccess &&
    !preview.isFetching &&
    (creditId === null || usedCredit?.id === creditId) &&
    (covered || !mixed || remaining === 0n)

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
    if (!ready || due === null) return
    setNotice(null)
    setError(null)
    const payments: SalePaymentInput[] = covered
      ? []
      : rows.map((row, i) => ({
          method: row.method,
          amount: mixed ? toApi(amounts[i]!) : due,
          ...(row.method === 'CREDIT' && { installments: row.installments }),
        }))
    send({
      items,
      payments,
      // Con el identificador, un reintento no gasta el saldo dos veces.
      ...(usedCredit && {
        requestId: crypto.randomUUID(),
        storeCredit: { id: usedCredit.id, amount: usedCredit.used },
      }),
      ...(payments.some((p) => p.method === 'CASH') &&
        cash.data?.enabled && {
          requestId: crypto.randomUUID(),
          cashSessionId: cash.data.session?.id,
        }),
      ...(channel === 'CORDOBA' && { channel, ...(notes.trim() && { notes: notes.trim() }) }),
    })
  }
  function send(body: CreateSaleBody) {
    const left = usedCredit?.remaining ?? 0
    createSale.mutate(body, {
      onSuccess: (sale) => {
        setRetry(null)
        const n = sale.items.reduce((acc, item) => acc + item.quantity, 0)
        setCart([])
        setCreditId(null)
        // Queda el primer medio, como venía; los montos se vuelven a escribir en la próxima.
        setRows((current) => [{ ...current[0], amount: '' }])
        // Vuelve al local, para que la próxima del mostrador no quede como de Córdoba (decisión de jazmin).
        setChannel('STORE')
        setNotes('')
        setNotice(
          `${sale.channel === 'CORDOBA' ? 'Venta de Córdoba' : 'Venta'} registrada: ${money(sale.total)}. ${
            n > 1 ? `Se descontaron ${n} prendas` : 'Se descontó 1 prenda'
          } del stock.${
            !sale.storeCredit
              ? ''
              : left > 0
                ? ` A ${sale.storeCredit.holderName} le quedan ${money(left)} a favor.`
                : ` ${sale.storeCredit.holderName} ya usó todo su saldo a favor.`
          }`,
        )
      },
      // Si otra vendió antes (INSUFFICIENT_STOCK) o cambió un precio, el stock y el preview se
      // vuelven a pedir solos (useCreateSale invalida las consultas).
      onError: (e) => {
        const code = apiErrorCode(e)
        setRetry(body.requestId && (!code || code === 'INTERNAL_ERROR') ? body : null)
        setError(apiErrorMessage(e))
      },
    })
  }

  // Con crédito y una prenda "solo contado", el aviso lo da el preview (CASH_ONLY_ITEM).
  const hasCashOnly = cart.some((line) => line.cashOnly)

  // Un saldo que viene de una compra con crédito también lleva la venta a precio tarjeta (S5 §7.2).
  const isCardPrice = isCredit || (usedCredit !== null && preview.data?.priceList === 'CARD')

  const priceOf = (variantId: number) =>
    mode === 'SALE' ? preview.data?.items.find((item) => item.variantId === variantId) : undefined

  return (
    <section className="flex flex-col gap-5">
      <div>
        <h1 className="page-title">Nueva venta</h1>
        {cash.data?.enabled && cash.data.session?.status !== 'OPEN' && (
          <a
            className="block rounded-xl bg-white p-3 font-semibold underline"
            href="/caja"
            target="_blank"
            rel="noopener noreferrer"
          >
            Abrir caja o revisar el turno para cobrar en efectivo ↗
          </a>
        )}
        {retry && (
          <div className={alertClass}>
            No se confirmó el resultado. Reintentá la venta original antes de cargar otra.
            <button
              type="button"
              className={primaryButton}
              disabled={createSale.isPending}
              onClick={() => send(retry)}
            >
              Reintentar la misma venta
            </button>
          </div>
        )}
        <p className="mt-2 text-muted">Elegí la prenda y el talle, sumala al carrito y cobrá.</p>
      </div>

      {notice && (
        <p
          role="status"
          className="rounded-xl border border-brand-line bg-brand-soft/90 p-3 text-brand-ink"
        >
          {notice}
        </p>
      )}

      <div className="grid items-start gap-5 md:grid-cols-2">
        <div className={cn(card, 'flex flex-col gap-4')}>
          <div className="flex flex-col gap-2">
            <div
              role="group"
              aria-labelledby="sale-channel"
              className="flex flex-wrap items-center gap-2"
            >
              <span id="sale-channel" className="text-sm text-muted">
                ¿Dónde se vendió?
              </span>
              {/* Los dos botones van juntos: en el celular bajan de línea los dos, no uno solo (HU-15). */}
              <div className="flex gap-2">
                {(
                  [
                    ['STORE', 'En el local'],
                    ['CORDOBA', 'Córdoba'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={channel === value}
                    onClick={() => {
                      setChannel(value)
                      // El saldo a favor se usa en el local (contrato S5 §7.1).
                      if (value === 'CORDOBA' && creditId !== null) setCreditId(null)
                    }}
                    className={optionClass(channel === value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {channel === 'CORDOBA' && (
              <>
                <input
                  aria-label="Nota"
                  placeholder="Nota: clienta, envío, etc."
                  maxLength={200}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className={field}
                />
                <p className="text-sm text-muted">
                  Las ventas de Córdoba salen del mismo stock y quedan marcadas para verlas aparte.
                  Se cargan cuando la jefa avisa que la clienta ya pagó.
                </p>
              </>
            )}
          </div>

          {/* En seña y cuenta no hay promo ni precio por cantidad: no se muestran. */}
          <ProductPicker cart={cart} onAdd={add} reservation={mode !== 'SALE'} />

          <div>
            <h2 className="font-serif text-[19px] font-semibold text-brand-ink">Carrito</h2>
            {cart.length === 0 ? (
              <p className="mt-2 rounded-xl bg-bg p-4 text-center text-muted">
                Todavía no agregaste prendas.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-brand-line/60">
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
                          {/* Con precios por cantidad, el total de la línea: el de cada una puede venir
                              redondeado. Con crédito va el precio tarjeta (S4 §3.11.2), no la promo (§8 #3). */}
                          {line.hasQuantityPrices && !isCardPrice ? (
                            price && ` · ${money(price.lineTotal)} en total`
                          ) : (
                            <>
                              {price && ` · ${money(price.unitPrice)} c/u`}
                              {line.promo && !isCardPrice && mode === 'SALE' && ' (promo)'}
                            </>
                          )}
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
          <h2 className="font-serif text-[19px] font-semibold text-brand-ink">Forma de pago</h2>
          {/* Seña y A cuenta, como en la demo, y A prueba (contrato S7). Solo con señas habilitado. */}
          {reservations.data?.enabled && (
            <div role="group" aria-label="Tipo de operación" className="flex flex-wrap gap-2">
              {(
                [
                  ['SALE', 'Venta'],
                  ['RESERVATION', 'Seña'],
                  ['ACCOUNT', 'A cuenta'],
                  ['TRIAL', 'A prueba'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  disabled={hasCashOnly && value !== 'SALE'}
                  onClick={() => {
                    setMode(value)
                    setNotice(null)
                    setError(null)
                  }}
                  className={cn(optionClass(mode === value), 'disabled:opacity-50')}
                >
                  {label}
                </button>
              ))}
              {hasCashOnly && (
                <p className="w-full text-sm text-muted">
                  Hay una prenda solo contado: va como Venta, sin crédito.
                </p>
              )}
            </div>
          )}
          {mode !== 'SALE' ? (
            <BookingPanel
              kind={mode}
              channel={channel === 'CORDOBA' ? 'CORDOBA' : 'STORE'}
              items={items}
              onDone={(message) => {
                setCart([])
                setMode('SALE')
                setNotice(message)
              }}
            />
          ) : (
            <>
              {channel === 'STORE' && (
                <StoreCreditPicker
                  creditId={creditId}
                  onChange={(id) => {
                    setCreditId(id)
                    setError(null)
                  }}
                />
              )}
              {covered ? (
                <p className="text-brand-ink">El saldo cubre toda la compra: no hay que cobrar.</p>
              ) : (
                <PaymentPicker
                  rows={rows}
                  onChange={(next) => {
                    setRows(next)
                    setError(null)
                  }}
                  installmentAmount={preview.data?.installmentAmount ?? null}
                  totalCents={totalCents}
                  cashOnly={hasCashOnly}
                />
              )}

              <div
                aria-live="polite"
                className="flex flex-col gap-2 border-t border-brand-line/70 pt-4"
              >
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
                    {usedCredit && (
                      <p className="flex justify-between gap-3 text-brand-ink">
                        <span>Saldo a favor</span>
                        <span className="whitespace-nowrap">{money(usedCredit.covered)}</span>
                      </p>
                    )}
                    {covered ? null : !mixed ? (
                      <p className="flex justify-between gap-3 text-brand-ink">
                        <span>
                          {credit ? creditText(credit.installments) : METHOD_LABEL[rows[0].method]}
                        </span>
                        {/* Con crédito, al lado va el valor de cada cuota (lo calcula el backend, §8 #14). */}
                        <span className="whitespace-nowrap">
                          {money(preview.data.installmentAmount ?? due ?? 0)}
                        </span>
                      </p>
                    ) : remaining === null ? (
                      <p className="text-muted">Escribí el monto de cada medio.</p>
                    ) : remaining >= 0n ? (
                      <p className="flex justify-between gap-3 text-brand-ink">
                        <span>Falta cobrar</span>
                        <span className="whitespace-nowrap">{money(toApi(remaining))}</span>
                      </p>
                    ) : (
                      <p className="flex justify-between gap-3 text-red-700">
                        <span>Sobran</span>
                        <span className="whitespace-nowrap">{money(toApi(-remaining))}</span>
                      </p>
                    )}
                    <p className="flex justify-between gap-3 text-xl font-bold text-brand-ink">
                      <span>Total</span>
                      <span className="whitespace-nowrap">{money(preview.data.total)}</span>
                    </p>
                    {usedCredit && (
                      <p className="text-sm text-muted">
                        {isCardPrice &&
                          !isCredit &&
                          'Va a precio tarjeta porque el saldo viene de una compra a ese precio. '}
                        {usedCredit.remaining > 0
                          ? `Le quedan ${money(usedCredit.remaining)} a favor hasta el ${formatDay(usedCredit.expiresOn)}.`
                          : 'Usa todo su saldo a favor.'}
                      </p>
                    )}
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
                disabled={
                  !ready ||
                  createSale.isPending ||
                  !!retry ||
                  (!covered && rows.some((r) => r.method === 'CASH') && !cash.data)
                }
                className={cn(primaryButton, 'w-full')}
              >
                {createSale.isPending ? 'Guardando…' : 'Confirmar venta'}
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  )
}

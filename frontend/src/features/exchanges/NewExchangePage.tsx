import { useCash } from '@/features/cash/api'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { apiErrorCode, apiErrorMessage } from '@/shared/api/client'
import { type PaymentRow, PaymentPicker } from '@/shared/components/PaymentPicker'
import { type CartLine, ProductPicker } from '@/shared/components/ProductPicker'
import { money } from '@/shared/lib/format'
import { amountError, fromApi, toApi, toCents } from '@/shared/lib/money-input'
import { type SalePaymentInput, sizeAndColor } from '@/shared/lib/payments'
import { alertClass, card, field, optionClass, primaryButton } from '@/shared/lib/styles'
import { cn } from '@/shared/lib/utils'
import { useCreateExchange, useExchangePreview } from './api'
import { PHONE, PHONE_MESSAGE } from './labels'
import { type ReturnedLine, ReturnPicker } from './ReturnPicker'
import type { CreateExchangeBody, ExchangeInput, ExchangePreview } from './types'

/** Sin venta identificada: la prenda y lo que se pagó por cada una, como se escribe. */
interface LooseLine extends CartLine {
  paid: string
}

const title = 'font-serif text-[19px] font-semibold text-brand-ink'
const labelText = 'text-sm font-semibold text-brand-ink'
const removeButton =
  'min-h-11 shrink-0 rounded-xl px-3 font-semibold text-brand-dark hover:bg-brand-soft'

/** Suma una prenda a la lista; si ya estaba, junta las cantidades. */
function merge<T extends CartLine>(lines: T[], line: T): T[] {
  return lines.some((l) => l.variantId === line.variantId)
    ? lines.map((l) =>
        l.variantId === line.variantId ? { ...l, quantity: l.quantity + line.quantity } : l,
      )
    : [...lines, line]
}

/**
 * /cambios/nuevo (HU-26, RF-42, RF-43, RF-48; contrato S5 §3.2 a §3.4), para las dos. Qué devuelve, qué se
 * lleva y cómo se cierra. La cuenta la hace el backend con la cotización; la pantalla no calcula.
 */
export function NewExchangePage() {
  const cash = useCash()
  const navigate = useNavigate()
  /** `false`: no se encontró la venta y se carga la prenda con lo que se pagó. */
  const [linked, setLinked] = useState(true)
  const [returned, setReturned] = useState<ReturnedLine[]>([])
  const [loose, setLoose] = useState<LooseLine[]>([])
  const [nothing, setNothing] = useState(false)
  const [deliveries, setDeliveries] = useState<CartLine[]>([])
  const [rows, setRows] = useState<PaymentRow[]>([{ method: 'CASH', amount: '', installments: 1 }])
  const [reason, setReason] = useState('')
  const [holderName, setHolderName] = useState('')
  const [phone, setPhone] = useState('')
  const [error, setError] = useState<string | null>(null)
  /** Pedido sin respuesta: no se sabe si se guardó. Se reintenta tal cual, con el mismo `requestId`. */
  const [unanswered, setUnanswered] = useState<CreateExchangeBody | null>(null)

  const isCredit = rows.some((row) => row.method === 'CREDIT')
  const mixed = rows.length > 1

  const input = useMemo<ExchangeInput | null>(() => {
    if (!nothing && deliveries.length === 0) return null
    const base = {
      deliveries: deliveries.map(({ variantId, quantity }) => ({ variantId, quantity })),
      priceList: nothing ? null : isCredit ? ('CARD' as const) : ('CASH' as const),
    }
    if (linked) {
      if (returned.length === 0) return null
      return {
        ...base,
        saleId: returned[0].candidate.saleId,
        returns: returned.map((r) => ({
          saleItemId: r.candidate.saleItemId,
          quantity: r.quantity,
        })),
      }
    }
    const paid = loose.map((l) => toCents(l.paid))
    if (loose.length === 0 || paid.some((cents) => cents === null || cents <= 0n)) return null
    return {
      ...base,
      saleId: null,
      returns: loose.map(({ variantId, quantity }, i) => ({
        variantId,
        quantity,
        recognizedUnitPrice: toApi(paid[i]!),
      })),
    }
  }, [linked, returned, loose, nothing, deliveries, isCredit])

  const preview = useExchangePreview(input, unanswered === null)
  const create = useCreateExchange()
  const quote = input === null || preview.isError ? undefined : preview.data

  // Con crédito elegido y sin cotización (por ejemplo, una "solo contado") la forma de pago sigue a la vista
  // para poder cambiarla.
  const showPayment = input !== null && !nothing && (quote ? quote.amountDue > 0 : isCredit)
  const dueCents = quote ? fromApi(quote.amountDue) : null
  const amounts = rows.map((row) => toCents(row.amount))
  const remaining =
    dueCents === null || amounts.some((cents) => cents === null || cents <= 0n)
      ? null
      : dueCents - amounts.reduce<bigint>((acc, cents) => acc + cents!, 0n)

  const needsHolder = quote !== undefined && quote.creditToIssue > 0
  const phoneOk = PHONE.test(phone.trim())
  const ready =
    quote !== undefined &&
    !preview.isFetching &&
    !preview.isPlaceholderData &&
    reason.trim() !== '' &&
    (quote.amountDue === 0 || !mixed || remaining === 0n) &&
    (!needsHolder || (holderName.trim() !== '' && phoneOk))

  const locked = unanswered !== null || create.isPending

  function send(body: CreateExchangeBody) {
    setError(null)
    create.mutate(body, {
      onSuccess: (exchange) =>
        navigate(`/cambios/${exchange.id}`, { replace: true, state: { created: true } }),
      onError: (e) => {
        // Sin `code` no contestó la API: el cambio pudo haberse guardado igual.
        const lost = apiErrorCode(e) === null
        setUnanswered(lost ? body : null)
        setError(lost ? null : apiErrorMessage(e))
      },
    })
  }

  function confirm() {
    if (!ready || !input) return
    const payments: SalePaymentInput[] =
      quote.amountDue === 0
        ? []
        : rows.map((row, i) => ({
            method: row.method,
            amount: mixed ? toApi(amounts[i]!) : quote.amountDue,
            ...(row.method === 'CREDIT' && { installments: row.installments }),
          }))
    send({
      ...input,
      requestId: crypto.randomUUID(),
      ...(payments.some((p) => p.method === 'CASH') &&
        cash.data?.enabled && { cashSessionId: cash.data.session?.id }),
      reason: reason.trim(),
      amountDue: quote.amountDue,
      creditToIssue: quote.creditToIssue,
      payments,
      ...(needsHolder && { holder: { name: holderName.trim(), phone: phone.trim() } }),
    })
  }

  const edit =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      setError(null)
      set(value)
    }

  return (
    <section className="flex flex-col gap-5">
      <Link
        to="/cambios"
        className="self-start font-semibold text-brand-dark underline-offset-2 hover:underline"
      >
        ← Volver a Cambios
      </Link>
      <div>
        <h1 className="page-title">Registrar un cambio</h1>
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
        <p className="mt-2 text-muted">
          Elegí qué devuelve la clienta y qué se lleva. El stock se acomoda solo.
        </p>
      </div>

      {/* Mientras no se sabe si el pedido se guardó, no se puede tocar nada: solo reintentar. */}
      <div className="grid items-start gap-5 md:grid-cols-2">
        <fieldset disabled={locked} className="flex min-w-0 flex-col gap-5">
          <div className={cn(card, 'flex flex-col gap-4')}>
            <h2 className={title}>Qué devuelve</h2>
            <p className="rounded-xl bg-bg p-3 text-sm text-brand-ink">
              Revisá que no esté rota, manchada ni fallada: esas no tienen cambio.
            </p>
            {linked ? (
              <ReturnPicker lines={returned} onChange={edit(setReturned)} />
            ) : (
              <LooseReturns lines={loose} onChange={edit(setLoose)} />
            )}
            <button
              type="button"
              onClick={() => {
                setLinked(!linked)
                setReturned([])
                setLoose([])
                setError(null)
              }}
              className="self-start font-semibold text-brand-dark underline underline-offset-2"
            >
              {linked ? 'No encuentro la venta' : 'Buscar la venta por el código'}
            </button>
          </div>

          <div className={cn(card, 'flex flex-col gap-4')}>
            <h2 className={title}>Qué se lleva</h2>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  [false, 'Se lleva otra prenda'],
                  [true, 'No se lleva nada'],
                ] as const
              ).map(([value, text]) => (
                <button
                  key={text}
                  type="button"
                  aria-pressed={nothing === value}
                  onClick={() => {
                    setNothing(value)
                    setError(null)
                    if (value) setDeliveries([])
                  }}
                  className={optionClass(nothing === value)}
                >
                  {text}
                </button>
              ))}
            </div>
            {!nothing && (
              <>
                <ProductPicker
                  cart={deliveries}
                  onAdd={(line) => edit(setDeliveries)(merge(deliveries, line))}
                />
                <Delivered
                  lines={deliveries}
                  quote={quote}
                  onRemove={(id) =>
                    edit(setDeliveries)(deliveries.filter((d) => d.variantId !== id))
                  }
                />
              </>
            )}
          </div>
        </fieldset>

        <div className={cn(card, 'flex min-w-0 flex-col gap-4')}>
          <fieldset disabled={locked} className="flex min-w-0 flex-col gap-4">
            <h2 className={title}>Cierre</h2>
            <div aria-live="polite">
              {input === null ? (
                <p className="text-muted">
                  La cuenta aparece cuando elegís qué devuelve y qué se lleva.
                </p>
              ) : preview.isError ? (
                <p role="alert" className={alertClass}>
                  {apiErrorMessage(preview.error)}
                </p>
              ) : !quote ? (
                <p className="text-muted">Calculando…</p>
              ) : (
                <Result quote={quote} dimmed={preview.isFetching} />
              )}
            </div>

            {showPayment && (
              <div className="flex flex-col gap-3 border-t border-brand-line/70 pt-4">
                <h3 className={labelText}>Forma de pago de la diferencia</h3>
                <PaymentPicker
                  rows={rows}
                  onChange={edit(setRows)}
                  installmentAmount={null}
                  totalCents={dueCents}
                  cashOnly={deliveries.some((d) => d.cashOnly)}
                />
                {mixed && quote && <Remaining cents={remaining} />}
              </div>
            )}

            {needsHolder && (
              <div className="flex flex-col gap-3 border-t border-brand-line/70 pt-4">
                <p className="text-sm text-muted">El saldo queda a nombre de la clienta.</p>
                <label className="flex flex-col gap-1">
                  <span className={labelText}>Nombre</span>
                  <input
                    autoComplete="off"
                    maxLength={80}
                    value={holderName}
                    onChange={(e) => setHolderName(e.target.value)}
                    className={field}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className={labelText}>Teléfono</span>
                  <input
                    type="tel"
                    autoComplete="off"
                    maxLength={20}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    aria-invalid={phone.trim() !== '' && !phoneOk}
                    aria-describedby={phone.trim() !== '' && !phoneOk ? 'phone-error' : undefined}
                    className={field}
                  />
                </label>
                {phone.trim() !== '' && !phoneOk && (
                  <p id="phone-error" className="text-sm text-red-700">
                    {PHONE_MESSAGE}
                  </p>
                )}
              </div>
            )}

            <label className="flex flex-col gap-1 border-t border-brand-line/70 pt-4">
              <span className={labelText}>Motivo</span>
              <input
                maxLength={200}
                placeholder="Ej.: no le quedó el talle"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className={field}
              />
            </label>
          </fieldset>

          {error && !preview.isError && (
            <p role="alert" className={alertClass}>
              {error}
            </p>
          )}
          {!unanswered && (
            <button
              type="button"
              onClick={confirm}
              disabled={!ready || create.isPending}
              className={cn(primaryButton, 'w-full')}
            >
              {create.isPending ? 'Guardando…' : 'Confirmar cambio'}
            </button>
          )}
          {unanswered && (
            <div role="alert" className={cn(alertClass, 'flex flex-col gap-3')}>
              <p>
                No hubo respuesta y no se sabe si el cambio se guardó. Reintentá: si ya se había
                guardado, no se repite.
              </p>
              <button
                type="button"
                onClick={() => send(unanswered)}
                disabled={create.isPending}
                className={cn(primaryButton, 'w-full')}
              >
                {create.isPending ? 'Guardando…' : 'Reintentar'}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

/** Sin venta identificada (contrato S5 §8 #9): la prenda y lo que se pagó. Después lo revisa la jefa. */
function LooseReturns({
  lines,
  onChange,
}: {
  lines: LooseLine[]
  onChange: (lines: LooseLine[]) => void
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        Cargá la prenda y cuánto se pagó. Queda marcado para que lo revise la jefa.
      </p>
      <ProductPicker
        cart={lines}
        ignoreStock
        onAdd={(line) => onChange(merge(lines, { ...line, paid: '' }))}
      />
      {lines.length > 0 && (
        <ul className="divide-y divide-brand-line/60">
          {lines.map((line) => {
            const error = amountError(line.paid)
            return (
              <li key={line.variantId} className="flex flex-col gap-2 py-3">
                <LineHeader
                  line={line}
                  onRemove={() => onChange(lines.filter((l) => l !== line))}
                />
                <label className="flex flex-col gap-1">
                  <span className={labelText}>¿Cuánto se pagó por cada una?</span>
                  <input
                    inputMode="decimal"
                    autoComplete="off"
                    value={line.paid}
                    onChange={(e) =>
                      onChange(lines.map((l) => (l === line ? { ...l, paid: e.target.value } : l)))
                    }
                    aria-invalid={error !== null}
                    aria-describedby={error ? `paid-error-${line.variantId}` : undefined}
                    className={field}
                  />
                </label>
                {error && (
                  <p id={`paid-error-${line.variantId}`} className="text-sm text-red-700">
                    {error}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function Delivered({
  lines,
  quote,
  onRemove,
}: {
  lines: CartLine[]
  quote: ExchangePreview | undefined
  onRemove: (variantId: number) => void
}) {
  if (lines.length === 0) return null
  return (
    <ul className="divide-y divide-brand-line/60">
      {lines.map((line) => {
        const priced = quote?.deliveries.find((d) => d.variant.id === line.variantId)
        return (
          <li key={line.variantId} className="py-3">
            <LineHeader
              line={line}
              price={priced && `${money(priced.lineTotal)}${line.quantity > 1 ? ' en total' : ''}`}
              onRemove={() => onRemove(line.variantId)}
            />
          </li>
        )
      })}
    </ul>
  )
}

function LineHeader({
  line,
  price,
  onRemove,
}: {
  line: CartLine
  price?: string
  onRemove: () => void
}) {
  const size = sizeAndColor(line.sizeLabel, line.color)
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="text-brand-ink">
          {line.quantity} × {line.productName}
        </p>
        <p className="text-sm text-muted">
          Talle {size}
          {price && ` · ${price}`}
        </p>
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Quitar ${line.productName} talle ${size}`}
        className={removeButton}
      >
        Quitar
      </button>
    </div>
  )
}

const row = 'flex justify-between gap-3'

function Result({ quote, dimmed }: { quote: ExchangePreview; dimmed: boolean }) {
  const even = quote.amountDue === 0 && quote.creditToIssue === 0
  return (
    <div className={cn('flex flex-col gap-1 text-brand-ink', dimmed && 'opacity-60')}>
      <p className={row}>
        <span>Devuelve</span>
        <span className="whitespace-nowrap">{money(quote.returnedTotal)}</span>
      </p>
      <p className={row}>
        <span>Se lleva</span>
        <span className="whitespace-nowrap">{money(quote.deliveredTotal)}</span>
      </p>
      <p className={cn(row, 'text-xl font-bold')}>
        {even ? (
          'No hay diferencia para cobrar'
        ) : (
          <>
            <span>{quote.amountDue > 0 ? 'Paga' : 'Queda a favor'}</span>
            <span className="whitespace-nowrap">
              {money(quote.amountDue > 0 ? quote.amountDue : quote.creditToIssue)}
            </span>
          </>
        )}
      </p>
      {/* §4.3: con la lista de cómo paga, la diferencia desaparece y tampoco queda saldo. */}
      {even && quote.deliveredTotal < quote.returnedTotal && (
        <p className="text-sm text-muted">Con esta forma de pago no se cobra ni queda saldo.</p>
      )}
    </div>
  )
}

/** Ayuda del pago mixto, como en Nueva venta; si cierra lo decide el backend. */
function Remaining({ cents }: { cents: bigint | null }) {
  if (cents === null) return <p className="text-muted">Escribí el monto de cada medio.</p>
  return (
    <p className={cn(row, cents < 0n ? 'text-red-700' : 'text-brand-ink')}>
      <span>{cents < 0n ? 'Sobran' : 'Falta cobrar'}</span>
      <span className="whitespace-nowrap">{money(toApi(cents < 0n ? -cents : cents))}</span>
    </p>
  )
}

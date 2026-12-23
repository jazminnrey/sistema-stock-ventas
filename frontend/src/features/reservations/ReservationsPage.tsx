import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { api, apiErrorCode, apiErrorMessage } from '@/shared/api/client'
import { formatDateTime, formatDay, money } from '@/shared/lib/format'
import { type PaymentMethod, METHOD_LABEL } from '@/shared/lib/payments'
import { ProductPicker, type CartLine } from '@/shared/components/ProductPicker'
import {
  card,
  field,
  alertClass,
  primaryButton,
  secondaryButton,
  optionClass,
} from '@/shared/lib/styles'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/shared/components/ui/dialog'
import { useCash } from '@/features/cash/api'
import {
  useRecords,
  useReservationsEnabled,
  useOperation,
  type Command,
  type Customer,
  type Entry,
} from './api'
const statusLabel = { PENDING: 'Pendiente', PAID: 'Saldada', CANCELLED: 'Cancelada' }
type Submit = (path: string, body: Record<string, unknown>, summary: string) => void

function Abono({
  max,
  submit,
  label,
}: {
  max: number
  submit: (data: Record<string, unknown>, info: string) => void
  label: string
}) {
  const cash = useCash()
  const [method, setMethod] = useState<PaymentMethod>('CASH')
  const blocked = method === 'CASH' && cash.data?.session?.status !== 'OPEN'
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget),
          amount = Number(form.get('amount'))
        submit(
          {
            payment: {
              method,
              amount,
              ...(method === 'CREDIT' && { installments: Number(form.get('installments')) }),
            },
            ...(method === 'CASH' && { cashSessionId: cash.data?.session?.id }),
          },
          money(amount) + ' · ' + METHOD_LABEL[method],
        )
      }}
    >
      <div className="grid gap-2 sm:grid-cols-2">
        <label>
          Importe del abono
          <input
            className={field}
            name="amount"
            type="number"
            inputMode="decimal"
            min="0.01"
            max={max}
            step="0.01"
            required
          />
        </label>
        <label>
          Medio de pago
          <select
            className={field}
            value={method}
            onChange={(e) => setMethod(e.target.value as PaymentMethod)}
          >
            {Object.entries(METHOD_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {method === 'CREDIT' && (
          <label>
            Cuotas
            <select className={field} name="installments">
              {[1, 3, 6].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {blocked && (
        <a href="/caja" target="_blank" rel="noopener noreferrer" className="underline">
          Abrí caja o revisá el turno para cobrar efectivo ↗
        </a>
      )}
      <button disabled={blocked || max <= 0} className={primaryButton}>
        {label}
      </button>
    </form>
  )
}

function NewReservation({
  customers,
  customerId,
  select,
  submit,
}: {
  customers: Customer[]
  customerId: number
  select: (id: number) => void
  submit: Submit
}) {
  const [cart, setCart] = useState<CartLine[]>([])
  const [search, setSearch] = useState('')
  const items = cart.map(({ variantId, quantity }) => ({ variantId, quantity }))
  const quote = useQuery({
    queryKey: ['reservations', 'preview', items],
    enabled: items.length > 0,
    retry: false,
    queryFn: async () =>
      (
        await api.post<{
          total: number
          lines: { variantId: number; unitPrice: number; label: string; quantity: number }[]
        }>('/reservations/preview', { items })
      ).data,
  })
  const customer = customers.find((c) => c.id === customerId)
  return (
    <section className={card + ' grid gap-4'}>
      <h2 className="text-xl font-semibold">Nueva seña</h2>
      <p>
        Se congela el precio efectivo sin promo. Podés recibir varios pagos por cualquier medio.
        Entregá la prenda recién al completar el total.
      </p>
      <label>
        Buscar clienta
        <input
          className={field}
          value={search}
          placeholder="Nombre o teléfono"
          onChange={(e) => {
            setSearch(e.target.value)
            select(0)
          }}
        />
      </label>
      <select
        aria-label="Clienta"
        className={field}
        value={customerId}
        onChange={(e) => select(Number(e.target.value))}
      >
        <option value={0}>Elegí una clienta</option>
        {customers
          .filter(
            (c) =>
              c.phone &&
              (c.id === customerId ||
                (c.name + ' ' + c.phone).toLowerCase().includes(search.toLowerCase())),
          )
          .map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {c.phone}
            </option>
          ))}
      </select>
      <details>
        <summary className="cursor-pointer font-semibold">Registrar clienta</summary>
        <form
          className="mt-3 grid gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            const form = new FormData(e.currentTarget)
            submit(
              '/customers',
              { name: form.get('name'), phone: form.get('phone') },
              'Registrar a ' + form.get('name') + ' · ' + form.get('phone'),
            )
          }}
        >
          <label>
            Nombre
            <input required className={field} name="name" maxLength={100} />
          </label>
          <label>
            Teléfono
            <input required type="tel" className={field} name="phone" maxLength={40} />
          </label>
          <button className={secondaryButton}>Guardar clienta</button>
        </form>
      </details>
      <ProductPicker
        reservation
        cart={cart}
        onAdd={(line) =>
          setCart((old) =>
            old.some((i) => i.variantId === line.variantId)
              ? old.map((i) =>
                  i.variantId === line.variantId
                    ? { ...i, quantity: i.quantity + line.quantity }
                    : i,
                )
              : [...old, line],
          )
        }
      />
      {cart.map((i) => (
        <div className="flex justify-between gap-3" key={i.variantId}>
          <span>
            {i.quantity} × {i.productName} · {i.sizeLabel} {i.color}{' '}
            {quote.data &&
              ' · c/u ' +
                money(quote.data.lines.find((l) => l.variantId === i.variantId)!.unitPrice)}
          </span>
          <button
            className="underline"
            onClick={() => setCart(cart.filter((x) => x.variantId !== i.variantId))}
          >
            Quitar
          </button>
        </div>
      ))}
      {quote.isError && <p className={alertClass}>{apiErrorMessage(quote.error)}</p>}
      {quote.data && (
        <>
          <strong>Total acordado · {money(quote.data.total)}</strong>
          {customer ? (
            <Abono
              max={quote.data.total}
              label="Registrar seña"
              submit={(payment, info) =>
                submit(
                  '',
                  { customerId, items, total: quote.data.total, ...payment },
                  customer.name + ' · Total ' + money(quote.data.total) + ' · Recibís ' + info,
                )
              }
            />
          ) : (
            <p>Elegí o registrá una clienta para continuar.</p>
          )}
        </>
      )}
    </section>
  )
}
export function ReservationsPage() {
  const enabled = useReservationsEnabled()
  const customers = useRecords<Customer>('/customers', !!enabled.data?.enabled)
  const list = useRecords<Entry>('', !!enabled.data?.enabled)
  const [customerId, select] = useState(0)
  const [filter, setFilter] = useState('PENDING')
  const [search, setSearch] = useState('')
  const [command, setCommand] = useState<Command | null>(null)
  const [message, setMessage] = useState('')
  const [lost, setLost] = useState(false)
  const action = useOperation()
  const submit: Submit = (path, data, summary) => {
    action.reset()
    setMessage('')
    setCommand({ path, data: { ...data, requestId: crypto.randomUUID() }, summary })
  }
  function confirm() {
    if (!command || action.isPending) return
    action.mutate(command, {
      onSuccess: (r) => {
        setCommand(null)
        setLost(false)
        if (command.path === '/customers') {
          select(r.id)
          setMessage('Clienta registrada y seleccionada.')
          return
        }
        setFilter(r.status ?? 'PENDING')
        setSearch('')
        setMessage(
          'Registro #' +
            r.id +
            ' · ' +
            (r.status === 'PAID'
              ? 'Pago completo.'
              : r.status === 'CANCELLED'
                ? 'Seña cancelada.' + (r.creditId ? ' Saldo a favor #' + r.creditId : '')
                : 'Abono guardado. Falta ' + money(r.balance ?? 0)),
        )
      },
      onError: (err) => {
        const code = apiErrorCode(err)
        if (!code || code === 'INTERNAL_ERROR') {
          setLost(true)
          return
        }
        setCommand(null)
        setLost(false)
      },
    })
  }
  if (enabled.isPending) return <p>Consultando…</p>
  if (!enabled.data?.enabled) return <p>Cuentas y señas todavía no está habilitado.</p>
  const rows = list.data?.filter(
    (r) =>
      r.status === filter &&
      [r.customer.name, r.customer.phone, r.description, '#' + r.id]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  return (
    <section className="mx-auto grid w-full max-w-3xl gap-4 text-brand-ink">
      <h1 className="page-title">Cuentas y señas</h1>
      <div className="flex flex-wrap gap-2">
        {Object.entries({ ...statusLabel, NEW: 'Nueva seña' }).map(([k, v]) => (
          <button
            type="button"
            className={optionClass(filter === k)}
            key={k}
            onClick={() => {
              setFilter(k)
              setMessage('')
              action.reset()
            }}
          >
            {v}
          </button>
        ))}
      </div>
      {message && (
        <p role="status" className={card}>
          {message}
        </p>
      )}
      {action.isError && !command && (
        <p role="alert" className={alertClass}>
          {apiErrorMessage(action.error)}
        </p>
      )}
      {(list.isError || customers.isError) && (
        <p className={alertClass}>No se pudieron consultar los registros. Actualizá la pantalla.</p>
      )}
      {filter === 'NEW' ? (
        <NewReservation
          customers={customers.data ?? []}
          customerId={customerId}
          select={select}
          submit={submit}
        />
      ) : (
        <>
          <input
            className={field}
            type="search"
            aria-label="Buscar"
            placeholder="Nombre, teléfono, prenda o número"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {rows?.length === 0 && <p>No hay registros para mostrar.</p>}
          {rows?.map((r) => (
            <details key={r.id} className={card}>
              <summary className="cursor-pointer">
                <strong>
                  #{r.id} · {r.customer.name} ·{' '}
                  {r.kind === 'ACCOUNT'
                    ? 'Cuenta'
                    : r.kind === 'RESERVATION'
                      ? 'Seña'
                      : 'Revisar origen'}
                </strong>
                <p>
                  {formatDateTime(r.createdAt)} ·{' '}
                  {r.status === 'PENDING' ? 'Falta ' + money(r.balance) : statusLabel[r.status]}
                </p>
              </summary>
              <div className="mt-4 grid gap-3">
                <p className="break-words">{r.description}</p>
                <p>
                  Total {money(r.total)} · Abonado {money(r.paid)}
                </p>
                {r.legacy && (
                  <p className="text-sm">
                    Importada de Cuentas. Sin vínculo automático con stock. Revisá la prenda antes
                    de entregarla o liberarla.
                  </p>
                )}
                {r.originalPayments && (
                  <p className="whitespace-pre-line break-words text-sm">{r.originalPayments}</p>
                )}
                {r.payments.map((p) => (
                  <p key={p.id}>
                    {formatDateTime(p.createdAt)} · {METHOD_LABEL[p.method]} · {money(p.amount)}
                  </p>
                ))}
                {r.saleId && (
                  <Link to={'/ventas/' + r.saleId} className="underline">
                    Ver venta #{r.saleId}
                  </Link>
                )}
                {r.credit && (
                  <p>
                    Saldo a favor #{r.credit.id} · {money(r.paid)} · vence el{' '}
                    {formatDay(r.credit.expiresOn)}
                  </p>
                )}
                {r.status === 'PENDING' && (
                  <>
                    <Abono
                      max={r.balance}
                      label="Registrar abono"
                      submit={(body, info) =>
                        submit(
                          '/' + r.id + '/payments',
                          body,
                          'Abono #' + r.id + ' · ' + r.customer.name + ' · ' + info,
                        )
                      }
                    />
                    {r.kind === 'RESERVATION' && (
                      <details>
                        <summary className="cursor-pointer font-semibold">Cancelar seña</summary>
                        <form
                          className="grid gap-2 pt-2"
                          onSubmit={(e) => {
                            e.preventDefault()
                            submit(
                              '/' + r.id + '/cancel',
                              { reason: new FormData(e.currentTarget).get('reason') },
                              'Cancelar seña #' +
                                r.id +
                                ' de ' +
                                r.customer.name +
                                ' y reconocer ' +
                                money(r.paid) +
                                ' a favor.' +
                                (r.legacy
                                  ? ' Revisá el stock manualmente.'
                                  : ' Se liberan las prendas.'),
                            )
                          }}
                        >
                          <label>
                            Motivo
                            <input className={field} name="reason" maxLength={250} required />
                          </label>
                          <button className={secondaryButton}>Cancelar seña</button>
                        </form>
                      </details>
                    )}
                  </>
                )}
              </div>
            </details>
          ))}
        </>
      )}
      {command && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !lost && !action.isPending) setCommand(null)
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Revisá la operación</DialogTitle>
              <DialogDescription>{command.summary}</DialogDescription>
            </DialogHeader>
            {lost && (
              <p role="alert">No se pudo confirmar el resultado. Reintentá el mismo pedido.</p>
            )}
            <DialogFooter>
              {!lost && (
                <button
                  className={secondaryButton}
                  disabled={action.isPending}
                  onClick={() => setCommand(null)}
                >
                  Volver
                </button>
              )}
              <button disabled={action.isPending} className={primaryButton} onClick={confirm}>
                {lost ? 'Reintentar' : 'Confirmar'}
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </section>
  )
}

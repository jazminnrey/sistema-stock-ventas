import { useState } from 'react'
import { Link } from 'react-router'
import { apiErrorMessage } from '@/shared/api/client'
import { formatDateTime, money } from '@/shared/lib/format'
import { METHOD_LABEL } from '@/shared/lib/payments'
import { cn } from '@/shared/lib/utils'
import { alertClass, card, field, optionClass, secondaryButton } from '@/shared/lib/styles'
import { useSession } from '@/features/auth/session-context'
import { Abono } from './Abono'
import { bookingMethods, useRecords, useReservationsEnabled, type Entry } from './api'
import { useConfirmed, type Submit } from './Operation'
import { LegacyTrials } from './LegacyTrials'
import { TRIAL_TONE } from './trial-tones'

type Status = 'PENDING' | 'PAID' | 'RETURNED'
const tabs: [Status, string][] = [
  ['PENDING', 'Probándose'],
  ['PAID', 'Pagó'],
  ['RETURNED', 'La devolvió'],
]
type Origin = 'ALL' | 'CORDOBA' | 'STORE'
const origins: [Origin, string][] = [
  ['ALL', 'Todas'],
  ['CORDOBA', 'Córdoba'],
  ['STORE', 'Empleadas'],
]
// Para buscar sin importar mayúsculas ni acentos.
const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/** Una prenda a prueba con sus tres salidas: Pagó, Se la queda a cuenta o La devolvió (contrato S7). */
function TrialCard({ r, submit }: { r: Entry; submit: Submit }) {
  const isOwner = useSession().user?.role === 'OWNER'
  const [paying, setPaying] = useState(false)
  const status = r.status as Status
  const cordoba = r.channel === 'CORDOBA'
  // Córdoba paga por transferencia, como hasta ahora: va primero.
  const methods = bookingMethods(isOwner && r.customer.cashPrice, false)
  const ordered = cordoba
    ? ['TRANSFER' as const, ...methods.filter((m) => m !== 'TRANSFER')]
    : methods
  return (
    <article className={cn(card, 'relative grid gap-3 overflow-hidden')}>
      <span aria-hidden className={cn('absolute inset-y-0 left-0 w-1.5', TRIAL_TONE[status].bar)} />
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <strong>
          #{r.id} · {r.customer.name} · {cordoba ? 'Córdoba' : 'Local'}
        </strong>
        <span
          className={cn('rounded-full px-3 py-0.5 text-sm font-semibold', TRIAL_TONE[status].soft)}
        >
          {tabs.find(([k]) => k === status)?.[1]}
        </span>
      </div>
      <p className="text-sm text-muted">Salió el {formatDateTime(r.createdAt)}</p>
      <p className="break-words">{r.description}</p>
      <p className="font-semibold">
        {money(r.total)}
        <span className="font-normal text-muted"> · precio efectivo o promo del día que salió</span>
      </p>
      {r.payments.map((p) => (
        <p key={p.id} className="text-sm">
          {formatDateTime(p.createdAt)} · {METHOD_LABEL[p.method]} · {money(p.amount)}
        </p>
      ))}
      {r.saleId && (
        <Link to={'/ventas/' + r.saleId} className="underline">
          Ver venta #{r.saleId}
        </Link>
      )}
      {status === 'PENDING' && (
        <>
          <div className="grid gap-2 sm:grid-cols-3">
            <button
              type="button"
              className={optionClass(paying)}
              aria-expanded={paying}
              onClick={() => setPaying(!paying)}
            >
              Pagó
            </button>
            <button
              type="button"
              className={secondaryButton}
              onClick={() =>
                submit(
                  '/' + r.id + '/to-account',
                  {},
                  r.customer.name +
                    ' se queda ' +
                    r.description +
                    ' a cuenta, a ' +
                    (r.customer.cashPrice
                      ? 'precio efectivo (' + money(r.total) + ').'
                      : 'precio tarjeta del día que salió.') +
                    ' La prenda no vuelve a descontarse.',
                )
              }
            >
              Se la queda a cuenta
            </button>
            <button
              type="button"
              className={secondaryButton}
              onClick={() =>
                submit(
                  '/' + r.id + '/return',
                  {},
                  r.customer.name + ' devolvió ' + r.description + '. Vuelve a estar disponible.',
                )
              }
            >
              La devolvió
            </button>
          </div>
          {paying && (
            <Abono
              max={r.total}
              fixed={r.total}
              methods={ordered}
              amountLabel="Importe (se paga entera)"
              label="Registrar el pago"
              submit={(body, info) =>
                submit(
                  '/' + r.id + '/payments',
                  body,
                  'Pagó #' + r.id + ' · ' + r.customer.name + ' · ' + info,
                )
              }
            />
          )}
        </>
      )}
    </article>
  )
}

/** Prendas a prueba de Córdoba y de las empleadas: apartadas hasta que deciden (contrato S7). */
export function TrialsPage() {
  const enabled = useReservationsEnabled()
  const on = !!enabled.data?.enabled
  const list = useRecords<Entry>('', on)
  const [tab, setTab] = useState<Status>('PENDING')
  const [old, setOld] = useState(false)
  const [origin, setOrigin] = useState<Origin>('ALL')
  const [search, setSearch] = useState('')
  const [message, setMessage] = useState('')
  const op = useConfirmed((r, cmd) => {
    setMessage(
      '#' +
        r.id +
        ' · ' +
        (cmd.path.endsWith('/return')
          ? 'Devuelta: la prenda vuelve a estar disponible.'
          : cmd.path.endsWith('/to-account')
            ? 'Pasó a la cuenta. Debe ' + money(r.balance ?? 0) + '. Está en «Cuentas y señas».'
            : 'Pagó. Quedó registrada la venta' + (r.saleId ? ' #' + r.saleId : '') + '.'),
    )
  })
  if (enabled.isPending) return <p>Consultando…</p>
  if (!on) return <p>A prueba todavía no está habilitado.</p>
  const text = plain(search.trim())
  const rows = list.data?.filter(
    (r) =>
      r.kind === 'TRIAL' &&
      r.status === tab &&
      (origin === 'ALL' || r.channel === origin) &&
      plain([r.customer.name, r.customer.phone, r.description, '#' + r.id].join(' ')).includes(
        text,
      ),
  )
  const current = (
    <>
      <div role="group" aria-label="Origen" className="flex flex-wrap gap-2 text-sm">
        {origins.map(([k, v]) => (
          <button
            type="button"
            key={k}
            aria-pressed={origin === k}
            className={cn(
              'rounded-full border px-3 py-1',
              origin === k ? 'border-brand bg-brand-soft font-semibold' : 'border-brand-line',
            )}
            onClick={() => setOrigin(k)}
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
      {op.action.isError && !op.pending && (
        <p role="alert" className={alertClass}>
          {apiErrorMessage(op.action.error)}
        </p>
      )}
      {list.isError && (
        <p className={alertClass}>No se pudieron consultar las prendas. Actualizá la pantalla.</p>
      )}
      <input
        className={field}
        type="search"
        aria-label="Buscar"
        placeholder="Nombre, teléfono, prenda o número"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {list.isPending && <p>Consultando…</p>}
      {rows?.length === 0 && <p>No hay prendas para mostrar.</p>}
      {rows?.map((r) => (
        <TrialCard key={r.id} r={r} submit={op.submit} />
      ))}
    </>
  )
  return (
    <section className="mx-auto grid w-full max-w-3xl gap-4 text-brand-ink">
      <h1 className="page-title">A prueba</h1>
      <p className="text-sm text-muted">
        Las prendas que se llevan para probarse (Córdoba y empleadas) quedan apartadas: nadie más
        las puede vender, pero todavía no son venta. Para dar una prenda a prueba, cargala en{' '}
        <Link to="/ventas/nueva" className="underline">
          Nueva venta
        </Link>{' '}
        y elegí «A prueba».
      </p>
      <div className="flex flex-wrap gap-2">
        {tabs.map(([k, v]) => (
          <button
            type="button"
            key={k}
            className={optionClass(!old && tab === k)}
            onClick={() => {
              setTab(k)
              setOld(false)
              setMessage('')
              op.action.reset()
            }}
          >
            {v}
          </button>
        ))}
        <button type="button" className={optionClass(old)} onClick={() => setOld(true)}>
          Lista vieja de Córdoba
        </button>
      </div>
      {old ? <LegacyTrials /> : current}
      {op.dialog}
    </section>
  )
}

import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { apiErrorMessage } from '@/shared/api/client'
import { formatDateTime, money } from '@/shared/lib/format'
import { ShowMore } from '@/shared/lib/ShowMore'
import { useDebounced } from '@/shared/lib/use-debounced'
import { METHOD_LABEL } from '@/shared/lib/payments'
import { cn } from '@/shared/lib/utils'
import { alertClass, card, field, optionClass, secondaryButton } from '@/shared/lib/styles'
import { useSession } from '@/features/auth/session-context'
import { Abono } from './Abono'
import { bookingMethods, useRecords, useReservationsEnabled, type Entry } from './api'
import { useConfirmed, type Submit } from './Operation'
import { LegacyTrialRow } from './LegacyTrialRow'
import { useLegacyTrials, type LegacyTrialStatus, type TrialOrigin } from './legacy-trials'
import { TRIAL_LABEL, TRIAL_STATUSES, TRIAL_TONE } from './trial-tones'

const origins: ['' | TrialOrigin, string][] = [
  ['', 'Todas'],
  ['CORDOBA', 'Córdoba'],
  ['STORE', 'Empleadas'],
]
/** Los filtros en la URL, para que «Volver» desde una venta deje la lista igual: `?estado=pago&origen=cordoba`. */
const STATUS_PARAM: Record<LegacyTrialStatus, string> = {
  ON_TRIAL: 'a-prueba',
  PAID: 'pago',
  RETURNED: 'devuelta',
  ACCOUNT: 'a-cuenta',
  EXCHANGE: 'cambio',
  UNCLEAR: 'sin-aclarar',
}
const ORIGIN_PARAM: Record<TrialOrigin, string> = { CORDOBA: 'cordoba', STORE: 'empleadas' }

/** El estado de una prenda de la app. Una cancelada no se muestra. */
const entryStatus = (r: Entry): LegacyTrialStatus | null =>
  r.status === 'PENDING' ? 'ON_TRIAL' : r.status === 'CANCELLED' ? null : r.status

// Para buscar sin importar mayúsculas ni acentos.
const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/** Una prenda a prueba con sus tres salidas: Pagó, Se la queda a cuenta o La devolvió (contrato S7). */
function TrialCard({ r, status, submit }: { r: Entry; status: LegacyTrialStatus; submit: Submit }) {
  const isOwner = useSession().user?.role === 'OWNER'
  const [paying, setPaying] = useState(false)
  const cordoba = r.channel === 'CORDOBA'
  // Córdoba paga por transferencia, como hasta ahora: va primero.
  const methods = bookingMethods(isOwner && r.customer.cashPrice, false)
  const ordered = cordoba
    ? ['TRANSFER' as const, ...methods.filter((m) => m !== 'TRANSFER')]
    : methods
  return (
    <article
      className={cn(
        'relative grid gap-3 overflow-hidden rounded-2xl border border-white/80 py-4 pr-4 pl-5 shadow-sm',
        TRIAL_TONE[status].soft,
      )}
    >
      <span aria-hidden className={cn('absolute inset-y-0 left-0 w-1.5', TRIAL_TONE[status].bar)} />
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <strong className="text-brand-ink">
          #{r.id} · {r.customer.name} · {cordoba ? 'Córdoba' : 'Local'}
        </strong>
        <span className="text-sm font-semibold">{TRIAL_LABEL[status]}</span>
      </div>
      <div className="grid gap-3 text-brand-ink">
        <p className="text-sm text-muted">
          Salió el{' '}
          {r.fromSheet
            ? formatDateTime(r.createdAt).split(' ')[0] + ' · De la planilla'
            : formatDateTime(r.createdAt)}
        </p>
        <p className="break-words">{r.description}</p>
        <p className="font-semibold">
          {money(r.total)}
          <span className="font-normal text-muted">
            {' '}
            · precio efectivo o promo del día que salió
          </span>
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
        {status === 'ON_TRIAL' && (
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
      </div>
    </article>
  )
}

/**
 * Prendas a prueba de Córdoba y de las empleadas (contrato S7), con el color de su estado. Primero las de la
 * app, que quedan apartadas hasta que deciden; después las de la hoja CORDOBA (HU-31) que ya estaban cerradas.
 */
export function TrialsPage() {
  const enabled = useReservationsEnabled()
  const on = !!enabled.data?.enabled
  const list = useRecords<Entry>('', on)
  const [params, setParams] = useSearchParams()
  const [status, setStatus] = useState<LegacyTrialStatus | ''>(
    () => TRIAL_STATUSES.find((s) => STATUS_PARAM[s] === params.get('estado')) ?? '',
  )
  const [origin, setOrigin] = useState<TrialOrigin | ''>(
    () =>
      (['CORDOBA', 'STORE'] as const).find((o) => ORIGIN_PARAM[o] === params.get('origen')) ?? '',
  )
  const [search, setSearch] = useState(params.get('buscar') ?? '')
  const old = useLegacyTrials(status, origin, useDebounced(search.trim()))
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

  const filter = (next: {
    status?: LegacyTrialStatus | ''
    origin?: TrialOrigin | ''
    search?: string
  }) => {
    const f = { status, origin, search, ...next }
    setStatus(f.status)
    setOrigin(f.origin)
    setSearch(f.search)
    setParams(
      {
        ...(f.status && { estado: STATUS_PARAM[f.status] }),
        ...(f.origin && { origen: ORIGIN_PARAM[f.origin] }),
        ...(f.search && { buscar: f.search }),
      },
      { replace: true },
    )
  }
  const text = plain(search.trim())
  const found = (list.data ?? []).flatMap((r) => {
    const state = entryStatus(r)
    const matches =
      r.kind === 'TRIAL' &&
      (!origin || r.channel === origin) &&
      plain([r.customer.name, r.customer.phone, r.description, '#' + r.id].join(' ')).includes(text)
    return state && matches ? [{ r, state }] : []
  })
  // Las que esperan una decisión, primero. El resto queda como viene: de la más nueva a la más vieja.
  const rows = found
    .filter((e) => !status || e.state === status)
    .sort((a, b) => Number(b.state === 'ON_TRIAL') - Number(a.state === 'ON_TRIAL'))
  const oldRows = old.data?.pages.flatMap((p) => p.items) ?? []
  const oldPage = old.data?.pages[0]
  const count = (s: LegacyTrialStatus) =>
    found.filter((e) => e.state === s).length + (oldPage?.counts[s] ?? 0)
  const loading = list.isPending || old.isPending

  return (
    <section className="mx-auto grid w-full max-w-3xl gap-4 text-brand-ink">
      <h1 className="page-title">A prueba</h1>
      <p className="text-sm text-muted">
        Las prendas que se llevan para probarse (Córdoba y empleadas) quedan apartadas: nadie más
        las puede vender, pero todavía no son venta. Para dar una prenda a prueba, cargala en{' '}
        <Link to="/ventas/nueva" className="underline">
          Nueva venta
        </Link>{' '}
        y elegí «A prueba». Lo que dice «De la planilla» se anotó antes de usar la app.
      </p>
      <div role="group" aria-label="Estado" className="flex flex-wrap gap-2 text-sm">
        <Chip on={!status} onClick={() => filter({ status: '' })} className="bg-white/80">
          Todas ({TRIAL_STATUSES.reduce((sum, s) => sum + count(s), 0)})
        </Chip>
        {TRIAL_STATUSES.map((s) => (
          <Chip
            key={s}
            on={status === s}
            onClick={() => filter({ status: s })}
            className={TRIAL_TONE[s].soft}
          >
            {TRIAL_LABEL[s]} ({count(s)})
          </Chip>
        ))}
      </div>
      <div role="group" aria-label="Quién se la llevó" className="flex flex-wrap gap-2 text-sm">
        {origins.map(([k, v]) => (
          <Chip
            key={k}
            on={origin === k}
            onClick={() => filter({ origin: k })}
            className="bg-white/80"
          >
            {v}
          </Chip>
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
      <input
        className={field}
        type="search"
        aria-label="Buscar"
        placeholder="Clienta, prenda, código o número"
        value={search}
        onChange={(e) => filter({ search: e.target.value })}
      />
      {list.isError && (
        <p role="alert" className={alertClass}>
          No se pudieron consultar las prendas. Actualizá la pantalla.
        </p>
      )}
      {old.isError && (
        <p role="alert" className={alertClass}>
          No se pudo consultar lo de la planilla. {apiErrorMessage(old.error)}
        </p>
      )}
      {loading && <p>Consultando…</p>}
      {!loading && !list.isError && !old.isError && rows.length === 0 && oldRows.length === 0 && (
        <p>No hay prendas para mostrar.</p>
      )}
      {rows.map(({ r, state }) => (
        <TrialCard key={r.id} r={r} status={state} submit={op.submit} />
      ))}
      {oldRows.length > 0 && (
        <>
          <div className={cn('grid gap-2', old.isPlaceholderData && 'opacity-60')}>
            {oldRows.map((t) => (
              <LegacyTrialRow key={t.id} t={t} />
            ))}
          </div>
          <ShowMore
            shown={rows.length + oldRows.length}
            total={rows.length + (oldPage?.total ?? 0)}
            query={old}
          />
        </>
      )}
      {op.dialog}
    </section>
  )
}

function Chip({
  on,
  className,
  ...props
}: { on: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={cn(
        'min-h-9 rounded-full border px-3 py-1',
        className,
        on ? 'border-brand font-semibold ring-1 ring-brand' : 'border-brand-line/60',
      )}
      {...props}
    />
  )
}

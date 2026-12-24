import { useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { apiErrorMessage } from '@/shared/api/client'
import { formatDateTime, formatDay, money } from '@/shared/lib/format'
import { METHOD_LABEL } from '@/shared/lib/payments'
import { matchesSearch } from '@/shared/lib/search'
import { card, field, alertClass, secondaryButton, optionClass } from '@/shared/lib/styles'
import { useSession } from '@/features/auth/session-context'
import { Abono } from './Abono'
import {
  useCustomerDetail,
  useRecords,
  useReservationsEnabled,
  useUpdateCustomer,
  bookingMethods,
  type Entry,
} from './api'
import { countText, folders, isOwed, owedBy } from './folders'
import { useConfirmed, type Submit } from './Operation'

const statusLabel = { PENDING: 'Pendientes', PAID: 'Saldadas', CANCELLED: 'Canceladas' }
const stateLabel = {
  PENDING: 'Pendiente',
  PAID: 'Saldada',
  CANCELLED: 'Cancelada',
  RETURNED: 'Devuelta',
}
const kindLabel = {
  ACCOUNT: 'Cuenta',
  RESERVATION: 'Seña',
  UNKNOWN: 'Revisar origen',
  TRIAL: 'A prueba',
}
type Tab = 'FOLDERS' | keyof typeof statusLabel
/** La solapa en la URL: `/senas?ver=pendientes&buscar=ana`, y la ficha en `&clienta=12`. */
const TAB_PARAM: Record<Tab, string> = {
  FOLDERS: '',
  PENDING: 'pendientes',
  PAID: 'saldadas',
  CANCELLED: 'canceladas',
}

/** Una seña o cuenta, con sus abonos, su venta y lo que se puede hacer si está pendiente. */
function RecordCard({
  r,
  submit,
  inFolder = false,
}: {
  r: Entry
  submit: Submit
  /** En la carpeta de la clienta el título es la prenda: el nombre ya está arriba. */
  inFolder?: boolean
}) {
  // Anular un fiado es solo de la jefa (contrato S7); el backend igual responde 403 a la empleada.
  const isOwner = useSession().user?.role === 'OWNER'
  const account = r.kind === 'ACCOUNT'
  const word = account ? 'Anular venta a cuenta' : 'Cancelar seña'
  return (
    <details className={card}>
      <summary className="cursor-pointer">
        <strong>
          {inFolder
            ? r.description
            : '#' + r.id + ' · ' + r.customer.name + ' · ' + kindLabel[r.kind]}
        </strong>
        <p>
          {inFolder && kindLabel[r.kind] + ' #' + r.id + ' · '}
          {formatDateTime(r.createdAt)} ·{' '}
          {r.status === 'PENDING'
            ? (r.kind === 'TRIAL' ? 'Si la paga, ' : 'Falta ') + money(r.balance)
            : stateLabel[r.status]}
        </p>
        {inFolder && isOwed(r) && (
          <p className="text-sm text-muted">
            Total {money(r.total)} · Abonado {money(r.paid)}
          </p>
        )}
      </summary>
      <div className="mt-4 grid gap-3">
        {!inFolder && <p className="break-words">{r.description}</p>}
        {r.kind === 'TRIAL' && (
          <Link to="/a-prueba" className="font-semibold underline">
            Se maneja en «A prueba»
          </Link>
        )}
        {r.deliveredAt && (
          <p className="font-semibold">
            Prenda entregada el {formatDateTime(r.deliveredAt)}
            {r.deliveredBy ? ' por ' + r.deliveredBy.name : ''}
          </p>
        )}
        {!(inFolder && isOwed(r)) && (
          <p>
            Total {money(r.total)} · Abonado {money(r.paid)}
          </p>
        )}
        {r.legacy && (
          <p className="text-sm">
            {r.status === 'PENDING'
              ? 'Viene de la planilla. Sin vínculo automático con stock. Revisá la prenda antes de entregarla o liberarla.'
              : 'Viene de la planilla, de antes de usar la app.'}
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
            <Link to={'/cambios?saldo=' + r.credit.id} className="underline">
              Saldo a favor #{r.credit.id}
            </Link>{' '}
            · de {money(r.paid)} · vence el {formatDay(r.credit.expiresOn)}
          </p>
        )}
        {r.kind === 'RESERVATION' && r.status !== 'CANCELLED' && !r.deliveredAt && (
          <button
            type="button"
            className={secondaryButton}
            onClick={() =>
              submit(
                '/' + r.id + '/deliver',
                {},
                'Marcar como entregada la seña #' +
                  r.id +
                  ' de ' +
                  r.customer.name +
                  (r.status === 'PAID'
                    ? '. Ya está pagada.'
                    : '. Falta cobrar ' +
                      money(r.balance) +
                      '. Después ya no se puede cancelar la seña.'),
              )
            }
          >
            Prenda entregada
          </button>
        )}
        {r.status === 'PENDING' && r.kind !== 'TRIAL' && (
          <>
            <Abono
              key={r.balance}
              max={r.balance}
              methods={bookingMethods(isOwner && account && r.customer.cashPrice)}
              label="Registrar abono"
              submit={(body, info) =>
                submit(
                  '/' + r.id + '/payments',
                  body,
                  'Abono #' + r.id + ' · ' + r.customer.name + ' · ' + info,
                )
              }
            />
            {((r.kind === 'RESERVATION' && !r.deliveredAt) || (account && isOwner)) && (
              <details>
                <summary className="cursor-pointer font-semibold">{word}</summary>
                <form
                  className="grid gap-2 pt-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    submit(
                      '/' + r.id + '/cancel',
                      { reason: new FormData(e.currentTarget).get('reason') },
                      word +
                        ' #' +
                        r.id +
                        ' de ' +
                        r.customer.name +
                        (r.paid > 0 ? ' y reconocer ' + money(r.paid) + ' a favor.' : '.') +
                        (r.legacy
                          ? ' Revisá el stock manualmente.'
                          : account
                            ? ' Las prendas vuelven al stock.'
                            : ' Se liberan las prendas.'),
                    )
                  }}
                >
                  <label>
                    Motivo
                    <input className={field} name="reason" maxLength={250} required />
                  </label>
                  <button className={secondaryButton}>{word}</button>
                </form>
              </details>
            )}
          </>
        )}
      </div>
    </details>
  )
}

/** Carpeta de la clienta (RF-29, RF-31): cuánto le falta en total, qué debe, abonos y sus datos. */
function CustomerCard({ id, submit }: { id: number; submit: Submit }) {
  const isOwner = useSession().user?.role === 'OWNER'
  const detail = useCustomerDetail(id)
  const update = useUpdateCustomer()
  const [editing, setEditing] = useState(false)
  if (detail.isPending) return <p>Consultando…</p>
  if (detail.isError)
    return (
      <p role="alert" className={alertClass}>
        {apiErrorMessage(detail.error)}
      </p>
    )
  const c = detail.data
  const owed = owedBy(c.records)
  const trials = c.records.filter((r) => r.kind === 'TRIAL' && r.status === 'PENDING')
  const closed = c.records.filter((r) => r.status !== 'PENDING')
  return (
    <section className={card + ' grid gap-4'}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="font-serif text-xl font-semibold">{c.name}</h2>
          <p className="text-sm text-muted">{c.phone ?? 'Sin teléfono'}</p>
          {c.cashPrice && (
            <p className="text-sm font-semibold">Paga a precio efectivo (fiado y a prueba)</p>
          )}
        </div>
        <div className="sm:text-right">
          <strong className="font-serif text-2xl">
            {owed.total > 0 ? 'Le falta pagar ' + money(owed.total) : 'No debe nada'}
          </strong>
          {owed.accounts.count > 0 && owed.deposits.count > 0 && (
            <p className="text-sm text-muted">
              Cuentas {money(owed.accounts.balance)} · Señas {money(owed.deposits.balance)}
            </p>
          )}
        </div>
      </div>
      {editing ? (
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            const form = new FormData(e.currentTarget)
            update.mutate(
              {
                id,
                name: String(form.get('name')).trim(),
                phone: String(form.get('phone')).trim(),
              },
              { onSuccess: () => setEditing(false) },
            )
          }}
        >
          <label>
            Nombre
            <input required className={field} name="name" maxLength={100} defaultValue={c.name} />
          </label>
          <label>
            Teléfono (opcional)
            <input
              type="tel"
              className={field}
              name="phone"
              maxLength={40}
              defaultValue={c.phone ?? ''}
            />
          </label>
          {update.isError && (
            <p role="alert" className={alertClass}>
              {apiErrorMessage(update.error)}
            </p>
          )}
          <div className="flex gap-2">
            <button className={secondaryButton} disabled={update.isPending}>
              {update.isPending ? 'Guardando…' : 'Guardar'}
            </button>
            <button type="button" className="underline" onClick={() => setEditing(false)}>
              Volver
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          className="justify-self-start underline"
          onClick={() => setEditing(true)}
        >
          Editar datos
        </button>
      )}
      {isOwner && (
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={c.cashPrice}
            disabled={update.isPending}
            onChange={(e) => update.mutate({ id, cashPrice: e.target.checked })}
          />
          <span>
            <strong>Paga a precio efectivo</strong> (empleada): el fiado va a precio efectivo y
            puede pagar con «Descontado del sueldo».
          </span>
        </label>
      )}
      {owed.pending.length > 0 && (
        <div className="grid gap-3 border-t border-brand-line/70 pt-4">
          <h3 className="font-semibold">Lo que debe</h3>
          <p className="text-sm text-muted">Tocá una prenda para ver sus abonos o cobrarla.</p>
          {owed.pending.map((r) => (
            <RecordCard key={r.id} r={r} submit={submit} inFolder />
          ))}
        </div>
      )}
      {c.debt > 0 && (
        <div className="grid gap-2 border-t border-brand-line/70 pt-4">
          <h3 className="font-semibold">Registrar abono a las cuentas</h3>
          <p className="text-sm text-muted">
            Se descuenta primero de la cuenta más vieja.
            {owed.deposits.count > 0 && ' Las señas se cobran tocando cada una, más arriba.'}
          </p>
          <Abono
            key={c.debt}
            max={c.debt}
            methods={bookingMethods(isOwner && c.cashPrice)}
            label="Registrar abono"
            submit={(body, info) =>
              submit('/customers/' + id + '/payments', body, 'Abono de ' + c.name + ' · ' + info)
            }
          />
        </div>
      )}
      {trials.length > 0 && (
        <div className="grid gap-3 border-t border-brand-line/70 pt-4">
          <h3 className="font-semibold">A prueba (todavía no es deuda)</h3>
          {trials.map((r) => (
            <RecordCard key={r.id} r={r} submit={submit} inFolder />
          ))}
        </div>
      )}
      {closed.length > 0 && (
        <details className="border-t border-brand-line/70 pt-4">
          <summary className="cursor-pointer font-semibold">Ya cerradas ({closed.length})</summary>
          <div className="mt-3 grid gap-3">
            {closed.map((r) => (
              <RecordCard key={r.id} r={r} submit={submit} inFolder />
            ))}
          </div>
        </details>
      )}
      {c.records.length === 0 && <p>No tiene registros.</p>}
    </section>
  )
}

export function ReservationsPage() {
  const enabled = useReservationsEnabled()
  const on = !!enabled.data?.enabled
  const list = useRecords<Entry>('', on)
  // Todo en la URL: así «Volver» desde una ficha o una venta deja la lista como estaba.
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const fromList = !!(useLocation().state as { fromList?: boolean } | null)?.fromList
  const [tab, setTabState] = useState<Tab>(
    () =>
      (Object.keys(TAB_PARAM) as Tab[]).find((k) => TAB_PARAM[k] === params.get('ver')) ??
      'FOLDERS',
  )
  const [search, setSearchText] = useState(params.get('buscar') ?? '')
  const customerId = Number(params.get('clienta')) || null
  const listParams = (nextTab: Tab, nextSearch: string) => ({
    ...(TAB_PARAM[nextTab] && { ver: TAB_PARAM[nextTab] }),
    ...(nextSearch && { buscar: nextSearch }),
  })
  const setTab = (next: Tab) => {
    setTabState(next)
    setParams(listParams(next, search), { replace: true })
  }
  const setSearch = (next: string) => {
    setSearchText(next)
    setParams(listParams(tab, next), { replace: true })
  }
  // La ficha es otra pantalla: se agrega al historial.
  const openCustomer = (id: number) => {
    setMessage('')
    op.action.reset()
    setParams({ ...listParams(tab, search), clienta: String(id) }, { state: { fromList: true } })
  }
  const closeCustomer = () => (fromList ? void navigate(-1) : setTab(tab))
  const [message, setMessage] = useState('')
  const op = useConfirmed((r, cmd) => {
    if (cmd.path.endsWith('/deliver')) {
      setMessage(
        'Registro #' +
          r.id +
          ' · Prenda entregada.' +
          (r.status === 'PAID' ? '' : ' El saldo sigue pendiente.'),
      )
      return
    }
    if (cmd.path.startsWith('/customers/')) {
      setMessage(
        r.debt === 0
          ? 'Abono guardado. No le quedan cuentas por pagar.'
          : 'Abono guardado. De las cuentas debe ' + money(r.debt ?? 0) + '.',
      )
      return
    }
    setMessage(
      'Registro #' +
        r.id +
        ' · ' +
        (r.status === 'PAID'
          ? 'Pago completo.' +
            (list.data?.find((e) => e.id === r.id)?.kind === 'RESERVATION'
              ? ' Cuando se lleve la prenda, tocá «Prenda entregada» en «Saldadas».'
              : '')
          : r.status === 'CANCELLED'
            ? (cmd.summary.startsWith('Anular') ? 'Venta a cuenta anulada.' : 'Seña cancelada.') +
              (r.creditId ? ' Saldo a favor #' + r.creditId : '')
            : 'Abono guardado. Falta ' + money(r.balance ?? 0)),
    )
  })
  if (enabled.isPending) return <p>Consultando…</p>
  if (!on) return <p>Cuentas y señas todavía no está habilitado.</p>
  const text = search.trim()
  const match = (r: Entry) =>
    matchesSearch(text, r.customer.name, [r.customer.phone, r.description, '#' + r.id])
  // Las prendas a prueba se manejan en su propia pantalla.
  const records = list.data?.filter((r) => r.kind !== 'TRIAL')
  const rows = records?.filter((r) => r.status === tab && match(r))
  const people =
    records &&
    folders(records).filter((f) => matchesSearch(text, f.customer.name, [f.customer.phone]))
  // Si lo que buscan está en otra pestaña (por ejemplo, una prenda ya saldada), se avisa. Lo pendiente de
  // las carpetas que se ven no hace falta repetirlo.
  const elsewhere = text
    ? (Object.keys(statusLabel) as (keyof typeof statusLabel)[])
        .filter((k) => k !== tab && !(tab === 'FOLDERS' && k === 'PENDING' && people?.length))
        .map((k) => [k, records?.filter((r) => r.status === k && match(r)).length ?? 0] as const)
        .filter(([, n]) => n > 0)
    : []
  const tabs: [Tab, string][] = [['FOLDERS', 'Por clienta'], ...Object.entries(statusLabel)] as [
    Tab,
    string,
  ][]
  return (
    <section className="mx-auto grid w-full max-w-3xl gap-4 text-brand-ink">
      <h1 className="page-title">Cuentas y señas</h1>
      <p className="text-sm text-muted">
        Para una seña o una cuenta nueva, cargá la venta en{' '}
        <Link to="/ventas/nueva" className="underline">
          Nueva venta
        </Link>{' '}
        y elegí «Seña» o «A cuenta».
      </p>
      <div className="flex flex-wrap gap-2">
        {tabs.map(([k, v]) => (
          <button
            type="button"
            className={optionClass(tab === k)}
            key={k}
            onClick={() => {
              setTab(k)
              setMessage('')
              op.action.reset()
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
      {op.action.isError && !op.pending && (
        <p role="alert" className={alertClass}>
          {apiErrorMessage(op.action.error)}
        </p>
      )}
      {list.isError && (
        <p className={alertClass}>No se pudieron consultar los registros. Actualizá la pantalla.</p>
      )}
      {customerId !== null ? (
        <>
          <button type="button" className="justify-self-start underline" onClick={closeCustomer}>
            ← Volver a la lista
          </button>
          <CustomerCard id={customerId} submit={op.submit} />
        </>
      ) : (
        <>
          <input
            className={field}
            type="search"
            aria-label="Buscar"
            placeholder={
              tab === 'FOLDERS' ? 'Nombre o teléfono' : 'Nombre, teléfono, prenda o número'
            }
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {tab === 'FOLDERS' && (
            <p className="text-sm text-muted">
              Una carpeta por clienta con todo lo que le falta pagar, cuentas y señas juntas.
            </p>
          )}
          {elsewhere.length > 0 && (
            <p className="flex flex-wrap items-baseline gap-2 text-sm">
              También hay resultados en:
              {elsewhere.map(([k, n]) => (
                <button
                  type="button"
                  key={k}
                  className="font-semibold underline"
                  onClick={() => setTab(k)}
                >
                  {statusLabel[k]} ({n})
                </button>
              ))}
            </p>
          )}
          {tab === 'FOLDERS' ? (
            <>
              {people?.length === 0 && (
                <p>
                  {text
                    ? 'Ninguna clienta con ese nombre debe algo.'
                    : 'No hay clientas con cuentas o señas pendientes.'}
                </p>
              )}
              {people?.map((d) => (
                <button
                  type="button"
                  key={d.customer.id}
                  onClick={() => openCustomer(d.customer.id)}
                  className={card + ' flex items-baseline justify-between gap-3 text-left'}
                >
                  <span>
                    <strong>{d.customer.name}</strong>
                    <small className="block text-muted">
                      {countText(d)} · desde {formatDateTime(d.oldest)}
                    </small>
                  </span>
                  <span className="text-right">
                    <small className="block text-muted">Le falta</small>
                    <strong className="whitespace-nowrap">{money(d.total)}</strong>
                  </span>
                </button>
              ))}
            </>
          ) : (
            <>
              {rows?.length === 0 && <p>No hay registros para mostrar.</p>}
              {rows?.map((r) => (
                <div key={r.id} className="grid gap-1">
                  <RecordCard r={r} submit={op.submit} />
                  <button
                    type="button"
                    className="justify-self-start text-sm underline"
                    onClick={() => openCustomer(r.customer.id)}
                  >
                    Ver todo lo de {r.customer.name}
                  </button>
                </div>
              ))}
            </>
          )}
        </>
      )}
      {op.dialog}
    </section>
  )
}

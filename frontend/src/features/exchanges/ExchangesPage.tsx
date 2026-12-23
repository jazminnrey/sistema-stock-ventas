import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useSession } from '@/features/auth/session-context'
import { apiErrorMessage } from '@/shared/api/client'
import { formatDateTime, formatDay, money } from '@/shared/lib/format'
import { alertClass, card, field, primaryButton, secondaryButton } from '@/shared/lib/styles'
import { cn } from '@/shared/lib/utils'
import { useExchanges, useStoreCredit } from './api'
import type { Exchange, StoreCredit } from './types'

const title = 'font-serif text-[19px] font-semibold text-brand-ink'
const linkText = 'font-semibold text-brand-dark underline underline-offset-2'

/**
 * /cambios (HU-26; contrato S5 §3.5 y §3.6). Las dos registran un cambio y buscan un saldo por el número del
 * papel; la lista, para revisar los que no tienen venta, solo la jefa.
 */
export function ExchangesPage() {
  const isOwner = useSession().user?.role === 'OWNER'
  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="page-title">Cambios</h1>
        <Link to="/cambios/nuevo" className={primaryButton}>
          Registrar un cambio
        </Link>
      </div>
      <CreditSearch />
      {isOwner && <ExchangeList />}
    </section>
  )
}

/** El número va en la URL: el detalle de un cambio trae directo a su saldo. */
function CreditSearch() {
  const [params, setParams] = useSearchParams()
  const id = params.get('saldo') ?? ''
  const [text, setText] = useState(id)
  const credit = useStoreCredit(id)

  return (
    <div className={cn(card, 'flex flex-col gap-3')}>
      <h2 className={title}>Buscar un saldo a favor</h2>
      <form
        className="flex flex-wrap items-end gap-2.5"
        onSubmit={(e) => {
          e.preventDefault()
          setParams({ saldo: text.trim() }, { replace: true })
        }}
      >
        <label className="flex flex-[1_1_160px] flex-col gap-1 sm:max-w-60">
          <span className="text-sm font-semibold text-brand-ink">Número del papel</span>
          <input
            inputMode="numeric"
            autoComplete="off"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className={field}
          />
        </label>
        <button type="submit" disabled={text.trim() === ''} className={secondaryButton}>
          Buscar
        </button>
      </form>
      {id !== '' && (
        <div aria-live="polite">
          {credit.isPending && <p className="text-muted">Buscando…</p>}
          {credit.isError && (
            <p role="alert" className={alertClass}>
              {apiErrorMessage(credit.error)}
            </p>
          )}
          {credit.data && <Credit credit={credit.data} />}
        </div>
      )}
    </div>
  )
}

function Credit({ credit: c }: { credit: StoreCredit }) {
  const expired = c.status === 'EXPIRED'
  return (
    <div className="flex flex-col gap-1 border-t border-brand-line/70 pt-3 text-brand-ink">
      <p className="font-semibold">
        N.º {c.id} · {c.holderName}
      </p>
      {c.holderPhone && <p>Teléfono: {c.holderPhone}</p>}
      <p className="text-xl font-bold">Disponible: {money(c.availableAmount)}</p>
      <p className={cn(expired && 'font-semibold text-[#8a2f1f]')}>
        {expired ? 'Venció' : 'Vence'} el {formatDay(c.expiresOn)}
      </p>
      <p className="text-sm text-muted">
        Era de {money(c.originalAmount)}. Lo registró {c.issuedBy.name} el{' '}
        {formatDateTime(c.issuedAt)} ·{' '}
        {c.exchangeId === null ? (
          <Link className={linkText} to="/senas">
            Seña #{c.reservationId}
          </Link>
        ) : (
          <Link to={`/cambios/${c.exchangeId}`} className={linkText}>
            cambio #{c.exchangeId}
          </Link>
        )}
        .
      </p>
    </div>
  )
}

const names = (lines: Exchange['deliveries']) =>
  lines.map((l) => `${l.quantity} × ${l.variant.product.name}`).join(', ')

function ExchangeList() {
  const [unlinked, setUnlinked] = useState(false)
  const list = useExchanges(unlinked)
  const items = list.data?.pages.flatMap((p) => p.items) ?? []
  const total = list.data?.pages[0]?.total ?? 0

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 sm:max-w-72">
        <span className="text-sm font-semibold text-brand-ink">Ver</span>
        <select
          value={unlinked ? 'unlinked' : ''}
          onChange={(e) => setUnlinked(e.target.value === 'unlinked')}
          className={field}
        >
          <option value="">Todos los cambios</option>
          <option value="unlinked">Sin venta identificada</option>
        </select>
      </label>
      {list.isPending && <p className="text-muted">Cargando…</p>}
      {list.isError && (
        <p role="alert" className={alertClass}>
          {apiErrorMessage(list.error)}
        </p>
      )}
      {list.data &&
        (items.length === 0 ? (
          <p className="surface rounded-2xl p-6 text-center text-muted">
            {unlinked ? 'No hay cambios sin venta identificada.' : 'Todavía no hay cambios.'}
          </p>
        ) : (
          <>
            <ul
              className={cn(
                card,
                'divide-y divide-brand-line/60 p-0 sm:p-0',
                list.isPlaceholderData && 'opacity-60',
              )}
            >
              {items.map((x) => (
                <li key={x.id}>
                  <Link
                    to={`/cambios/${x.id}`}
                    className="flex justify-between gap-3 px-4 py-3.5 hover:bg-brand-soft/40"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-brand-ink">
                        #{x.id} · {formatDateTime(x.createdAt)} · {x.user.name}
                      </p>
                      <p className="text-sm text-muted">
                        Devolvió {names(x.returns)}
                        {x.deliveries.length > 0
                          ? ` · Se llevó ${names(x.deliveries)}`
                          : ' · No se llevó nada'}
                      </p>
                      <p className="text-sm text-muted">
                        {x.saleId === null ? 'Sin venta identificada' : `Venta #${x.saleId}`} ·{' '}
                        {x.reason}
                      </p>
                    </div>
                    <p className="shrink-0 text-right text-sm text-brand-ink">
                      {x.amountDue > 0 ? (
                        <>
                          Pagó <b className="block text-base">{money(x.amountDue)}</b>
                        </>
                      ) : x.creditIssued > 0 ? (
                        <>
                          A favor <b className="block text-base">{money(x.creditIssued)}</b>
                        </>
                      ) : (
                        'Sin diferencia'
                      )}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
              <p>
                Mostrando {items.length} de {total}
              </p>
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
          </>
        ))}
    </div>
  )
}

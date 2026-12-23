import { Link, useLocation, useParams } from 'react-router'
import { apiErrorMessage } from '@/shared/api/client'
import { formatDateTime, formatDay, money } from '@/shared/lib/format'
import { creditText, METHOD_LABEL } from '@/shared/lib/payments'
import { alertClass, card } from '@/shared/lib/styles'
import { cn } from '@/shared/lib/utils'
import { useExchange } from './api'
import { variantText } from './labels'
import type { ExchangeLine } from './types'

const title = 'font-serif text-[19px] font-semibold text-brand-ink'

/** /cambios/:id (contrato S5 §3.5), para las dos. Si quedó saldo, lo que hay que copiar en el papel. */
export function ExchangePage() {
  const exchange = useExchange(Number(useParams().id))
  const created = (useLocation().state as { created?: boolean } | null)?.created

  const back = (
    <Link
      to="/cambios"
      className="self-start font-semibold text-brand-dark underline-offset-2 hover:underline"
    >
      ← Volver a Cambios
    </Link>
  )
  if (exchange.isPending) return <p className="text-muted">Cargando…</p>
  if (exchange.isError) {
    return (
      <section className="flex flex-col gap-4">
        {back}
        <p role="alert" className={alertClass}>
          {apiErrorMessage(exchange.error)}
        </p>
      </section>
    )
  }

  const x = exchange.data
  return (
    <section className="flex flex-col gap-5">
      {back}
      {created && (
        <p
          role="status"
          className="rounded-xl border border-brand-line bg-brand-soft/90 p-3 text-brand-ink"
        >
          Cambio registrado. El stock ya está actualizado.
        </p>
      )}
      <div>
        <h1 className="page-title">Cambio #{x.id}</h1>
        <p className="mt-2 text-muted">
          {formatDateTime(x.createdAt)} · Lo registró {x.user.name}
        </p>
        <p className="mt-1 text-brand-ink">Motivo: {x.reason}</p>
        <p className="mt-1 text-brand-ink">
          {x.saleId === null ? (
            'Sin venta identificada'
          ) : (
            <Link
              to={`/ventas/${x.saleId}`}
              className="font-semibold text-brand-dark underline underline-offset-2"
            >
              Venta #{x.saleId}
            </Link>
          )}
        </p>
      </div>

      {x.storeCredit && (
        <div className={cn(card, 'flex flex-col gap-1 text-brand-ink')}>
          <h2 className={title}>Saldo a favor</h2>
          <p className="text-3xl font-bold">N.º {x.storeCredit.id}</p>
          <p className="text-xl font-bold">{money(x.storeCredit.originalAmount)}</p>
          <p>Vence el {formatDay(x.storeCredit.expiresOn)}</p>
          <p className="text-sm text-muted">
            Copiá el número, el importe y el vencimiento en el papel de la clienta.
          </p>
          <Link
            to={`/cambios?saldo=${x.storeCredit.id}`}
            className="mt-1 self-start font-semibold text-brand-dark underline underline-offset-2"
          >
            Ver el saldo
          </Link>
        </div>
      )}

      <div className={cn(card, 'flex flex-col gap-4')}>
        <Lines heading="Devolvió" lines={x.returns} total={x.returnedTotal} />
        {x.deliveries.length === 0 ? (
          <p className="text-muted">No se llevó nada.</p>
        ) : (
          <Lines heading="Se llevó" lines={x.deliveries} total={x.deliveredTotal} />
        )}
        {x.payments.length > 0 && (
          <div>
            <h2 className={title}>Pagó la diferencia</h2>
            <ul className="mt-2 flex flex-col gap-1">
              {x.payments.map((p) => (
                <li key={p.id} className="flex justify-between gap-3 text-brand-ink">
                  <span>
                    {p.installments ? creditText(p.installments) : METHOD_LABEL[p.method]}
                    {p.installmentAmount !== null && ` de ${money(p.installmentAmount)}`}
                  </span>
                  <span className="whitespace-nowrap">{money(p.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="flex justify-between gap-3 border-t border-brand-line/70 pt-3 text-xl font-bold text-brand-ink">
          {x.amountDue > 0 ? (
            <>
              <span>Total cobrado</span>
              <span className="whitespace-nowrap">{money(x.amountDue)}</span>
            </>
          ) : x.creditIssued > 0 ? (
            <>
              <span>Quedó a favor</span>
              <span className="whitespace-nowrap">{money(x.creditIssued)}</span>
            </>
          ) : (
            'Sin diferencia para cobrar'
          )}
        </p>
      </div>
    </section>
  )
}

function Lines({
  heading,
  lines,
  total,
}: {
  heading: string
  lines: ExchangeLine[]
  total: number
}) {
  return (
    <div>
      <h2 className={cn(title, 'flex justify-between gap-3')}>
        {heading}
        <span className="whitespace-nowrap">{money(total)}</span>
      </h2>
      <ul className="divide-y divide-brand-line/60">
        {lines.map((line) => (
          <li key={line.variant.id} className="flex justify-between gap-3 py-3">
            <div>
              <p className="text-brand-ink">
                {line.quantity} × {line.variant.product.name}
              </p>
              <p className="text-sm text-muted">
                {line.variant.product.code} · {variantText(line.variant)}
              </p>
            </div>
            <p className="shrink-0 text-brand-ink">{money(line.lineTotal)}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

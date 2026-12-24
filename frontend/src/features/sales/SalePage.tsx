import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useSession } from '@/features/auth/session-context'
import { apiErrorMessage } from '@/shared/api/client'
import { formatDateTime, money } from '@/shared/lib/format'
import { cn } from '@/shared/lib/utils'
import { creditText, METHOD_LABEL } from '@/shared/lib/payments'
import { useSale } from './api'
import { alertClass, card, secondaryButton } from '@/shared/lib/styles'
import { VoidSaleDialog } from './VoidSaleDialog'

/** Fecha ISO → "aaaa-mm-dd" del día en Argentina, para volver a la lista de ese día. */
const dayInArgentina = (iso: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(
    new Date(iso),
  )

/** /ventas/:id (contrato S3 §3.4): líneas con el precio cobrado (RF-20), pagos y, si está anulada, por qué. */
export function SalePage() {
  const id = Number(useParams().id)
  const sale = useSale(id)
  const isOwner = useSession().user?.role === 'OWNER'
  const navigate = useNavigate()
  const [voiding, setVoiding] = useState(false)

  if (sale.isPending) return <p className="text-muted">Cargando…</p>
  if (sale.isError) {
    return (
      <section className="flex flex-col gap-4">
        <BackLink />
        <p role="alert" className={alertClass}>
          {apiErrorMessage(sale.error)}
        </p>
      </section>
    )
  }

  const s = sale.data
  const mixed = s.payments.length > 1 || (!!s.storeCredit && s.payments.length > 0)
  return (
    <section className="flex flex-col gap-5">
      <BackLink day={dayInArgentina(s.createdAt)} />
      <div>
        <h1 className="page-title">Venta #{s.id}</h1>
        <p className="mt-2 text-muted">
          {formatDateTime(s.createdAt)} · Vendió {s.seller.name}
        </p>
        {s.channel === 'CORDOBA' && (
          <p className="mt-1 font-semibold text-brand-ink">Venta de Córdoba</p>
        )}
        {s.notes && <p className="mt-1 text-brand-ink">Nota: {s.notes}</p>}
      </div>

      {s.status === 'VOIDED' && (
        <div className="surface rounded-xl p-4 text-brand-ink">
          <p className="font-bold">Venta anulada</p>
          <p className="mt-1 text-sm">
            {s.voidedAt && formatDateTime(s.voidedAt)}
            {s.voidedBy && ` · Anuló ${s.voidedBy.name}`}
          </p>
          {s.voidReason && <p className="mt-1 text-sm">Motivo: {s.voidReason}</p>}
        </div>
      )}

      <div className={cn(card, 'flex flex-col gap-4')}>
        <h2 className="font-serif text-[19px] font-semibold text-brand-ink">Prendas</h2>
        <ul className="divide-y divide-brand-line/60">
          {s.items.map((item) => (
            <li key={item.id} className="flex justify-between gap-3 py-3">
              <div>
                <p className="text-brand-ink">
                  {item.quantity} × {item.product.name}
                </p>
                <p className="text-sm text-muted">
                  {item.product.code} · Talle {item.size.label}
                  {item.color && ` · ${item.color}`} · {money(item.unitPrice)} c/u
                </p>
              </div>
              <p className="shrink-0 text-brand-ink">{money(item.lineTotal)}</p>
            </li>
          ))}
        </ul>

        <h2 className="font-serif text-[19px] font-semibold text-brand-ink">Pago</h2>
        {/* Con varios medios, cada fila lleva su monto y la cuota va en el texto. */}
        <ul className="flex flex-col gap-1">
          {s.storeCredit && (
            <li className="flex justify-between gap-3 text-brand-ink">
              <span>
                <Link
                  to={`/cambios?saldo=${s.storeCredit.id}`}
                  className="font-semibold text-brand-dark underline underline-offset-2"
                >
                  Saldo a favor
                </Link>{' '}
                de {s.storeCredit.holderName}
              </span>
              <span className="whitespace-nowrap">{money(s.storeCredit.covered)}</span>
            </li>
          )}
          {s.payments.map((p) => (
            <li key={p.id} className="flex justify-between gap-3 text-brand-ink">
              <span>
                {p.installments ? creditText(p.installments) : METHOD_LABEL[p.method]}
                {mixed && p.installmentAmount !== null && ` de ${money(p.installmentAmount)}`}
                {p.reference && <span className="text-sm text-muted"> · {p.reference}</span>}
              </span>
              {/* Con un solo pago con crédito, el valor de cada cuota; el total va abajo. */}
              <span className="whitespace-nowrap">
                {money(mixed ? p.amount : (p.installmentAmount ?? p.amount))}
              </span>
            </li>
          ))}
        </ul>
        <p className="flex justify-between gap-3 border-t border-brand-line/70 pt-3 text-xl font-bold text-brand-ink">
          <span>Total</span>
          <span className={cn('whitespace-nowrap', s.status === 'VOIDED' && 'line-through')}>
            {money(s.total)}
          </span>
        </p>
      </div>

      {s.exchanges.length > 0 && (
        <div className={cn(card, 'flex flex-col gap-2')}>
          <h2 className="font-serif text-[19px] font-semibold text-brand-ink">Cambios</h2>
          <ul className="flex flex-col gap-1">
            {s.exchanges.map((x) => (
              <li key={x.id}>
                <Link
                  to={`/cambios/${x.id}`}
                  className="font-semibold text-brand-dark underline underline-offset-2"
                >
                  Cambio #{x.id} · {formatDateTime(x.createdAt)}
                </Link>
              </li>
            ))}
          </ul>
          {isOwner && (
            <p className="text-sm text-muted">Una venta con cambios no se puede anular.</p>
          )}
        </div>
      )}

      {/* Solo la jefa anula (RF-25); el backend igual responde 403 a la empleada (RNF-07). */}
      {isOwner && s.status === 'COMPLETED' && s.exchanges.length === 0 && (
        <button
          type="button"
          onClick={() => setVoiding(true)}
          className={cn(secondaryButton, 'self-start')}
        >
          Anular venta
        </button>
      )}
      {voiding && (
        <VoidSaleDialog
          hasStoreCredit={!!s.storeCredit}
          hasCash={s.payments.some((p) => p.method === 'CASH')}
          saleId={s.id}
          onClose={() => setVoiding(false)}
          // Vuelve a las ventas de ese día, con el aviso (decisión de jazmin).
          onVoided={() =>
            navigate(`/ventas?fecha=${dayInArgentina(s.createdAt)}`, {
              state: { voided: s.id },
            })
          }
        />
      )}
    </section>
  )
}

function BackLink({ day }: { day?: string }) {
  // Si se llegó desde la lista, vuelve a sus mismos filtros (HU-13); si no, a las ventas de ese día.
  const back = (useLocation().state as { back?: string } | null)?.back
  return (
    <Link
      to={back !== undefined ? `/ventas${back}` : day ? `/ventas?fecha=${day}` : '/ventas'}
      className="self-start font-semibold text-brand-dark underline-offset-2 hover:underline"
    >
      ← Volver a las ventas
    </Link>
  )
}

import { apiErrorMessage } from '@/shared/api/client'
import { formatDay, money } from '@/shared/lib/format'
import { cn } from '@/shared/lib/utils'
import { METHOD_LABEL, METHODS, type PaymentMethod } from '@/shared/lib/payments'
import { useDaySummary } from './api'
import { garments, salesText } from './labels'
import { alertClass, card } from '@/shared/lib/styles'
import type { DaySummary } from './types'

/**
 * Tarjeta "Por forma de pago" (RF-39; contrato S4 §3.4; demo `v-caja`, sin la caja). Muestra el día entero:
 * los otros filtros de la lista no la cambian. Todos los montos los calcula el backend; el ancho de cada
 * barra es solo dibujo (monto ÷ el más alto).
 */
export function DaySummaryCard({ date, isToday }: { date: string; isToday: boolean }) {
  const summary = useDaySummary(date, true)

  return (
    <div className={cn(card, summary.isPlaceholderData && 'opacity-60')}>
      <h2 className="font-serif text-[19px] font-semibold text-brand-ink">Por forma de pago</h2>
      {summary.isPending && <p className="mt-3 text-muted">Cargando…</p>}
      {summary.isError && (
        <p role="alert" className={cn(alertClass, 'mt-3')}>
          {apiErrorMessage(summary.error)}
        </p>
      )}
      {summary.data && <Body data={summary.data} isToday={isToday} />}
    </div>
  )
}

function Body({ data, isToday }: { data: DaySummary; isToday: boolean }) {
  const amountOf = (method: PaymentMethod) =>
    data.byMethod.find((m) => m.method === method)?.amount ?? 0
  const max = Math.max(1, ...data.byMethod.map((m) => m.amount))
  const cordoba = data.byChannel.find((c) => c.channel === 'CORDOBA') ?? { amount: 0, count: 0 }

  return (
    <>
      <div className="mt-3 mb-4 flex flex-wrap gap-5 text-muted">
        <p>
          <b className="block text-xl text-brand-ink">{money(data.total)}</b>
          {isToday ? 'cobrado hoy' : `cobrado el ${formatDay(data.date)}`}
        </p>
        <p>
          <b className="block text-xl text-brand-ink">{data.salesCount}</b>
          {data.salesCount === 1 ? 'venta' : 'ventas'}
        </p>
        {!!data.legacy?.garments && (
          <p>
            <b className="block text-xl text-brand-ink">{data.legacy.garments}</b>
            {data.legacy.garments === 1 ? 'prenda' : 'prendas'} en la planilla
          </p>
        )}
      </div>
      {/* Una sola grilla para las 5 filas: así las barras quedan alineadas aunque cambie el ancho del monto. */}
      <ul className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5">
        {METHODS.map((method) => {
          const amount = amountOf(method)
          return (
            <li key={method} className="contents">
              <span className="text-brand-ink">{METHOD_LABEL[method]}</span>
              <span aria-hidden="true" className="h-3 rounded-md bg-brand-soft">
                <span
                  className="block h-3 rounded-md bg-brand"
                  style={{ width: `${(amount / max) * 100}%` }}
                />
              </span>
              <span className="text-right whitespace-nowrap text-brand-ink">{money(amount)}</span>
            </li>
          )
        })}
      </ul>
      <div className="mt-3 flex flex-col gap-1 border-t border-dashed border-brand-line/70 pt-3 text-brand-ink">
        <p>
          Córdoba: {money(cordoba.amount)} ({salesText(cordoba.count)})
        </p>
        <p>
          Cambios: {data.exchanges.count} ({money(data.exchanges.collected)} de diferencia), ya
          suman en el total
        </p>
        {data.payroll.amount > 0 && (
          <p>
            Descontado del sueldo: {money(data.payroll.amount)} ({salesText(data.payroll.count)}),
            suma en el total y no entra en la caja
          </p>
        )}
        {!!data.storeCredit?.count && (
          <p>
            Pagado con saldo a favor: {money(data.storeCredit.amount)} (
            {salesText(data.storeCredit.count)}), no suma porque ya se había cobrado antes
          </p>
        )}
        {data.legacy && (data.legacy.garments > 0 || data.legacy.collected > 0) && (
          <p>
            De la planilla: {money(data.legacy.collected)} ({garments(data.legacy.garments)}), ya
            suma en el total
            {data.legacy.unknownMethod > 0 &&
              `. De eso, ${money(data.legacy.unknownMethod)} sin forma de pago anotada`}
          </p>
        )}
        {!!data.oldDebts?.count && (
          <p>
            Pagos de cuentas viejas: {money(data.oldDebts.collected)} ({data.oldDebts.count}), ya
            suman en el total
          </p>
        )}
        <p className="text-muted">
          Anuladas: {data.voided.count} ({money(data.voided.amount)}), no suman
        </p>
      </div>
    </>
  )
}

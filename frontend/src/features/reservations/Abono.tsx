import { useState } from 'react'
import { useCash } from '@/features/cash/api'
import { money } from '@/shared/lib/format'
import { type PaymentMethod, METHOD_LABEL } from '@/shared/lib/payments'
import { field, primaryButton } from '@/shared/lib/styles'

/**
 * Un pago con un solo medio: abono de seña o cuenta, la seña inicial o la entrega de un fiado. Con
 * `optional`, el importe puede quedar vacío (fiado sin entrega).
 */
export function Abono({
  max,
  submit,
  label,
  amountLabel = 'Importe del abono',
  optional = false,
  methods = ['CASH', 'DEBIT', 'CREDIT', 'TRANSFER', 'QR'],
  fixed,
}: {
  max: number
  submit: (data: Record<string, unknown>, info: string) => void
  label: string
  amountLabel?: string
  optional?: boolean
  /** Medios que se ofrecen (por defecto, los de una venta). */
  methods?: PaymentMethod[]
  /** Importe fijo (la prenda a prueba se paga entera): no se puede cambiar. */
  fixed?: number
}) {
  const cash = useCash()
  const [method, setMethod] = useState<PaymentMethod>(methods[0])
  const [amount, setAmount] = useState(fixed === undefined ? '' : String(fixed))
  const empty = amount.trim() === ''
  const blocked = !empty && method === 'CASH' && cash.data?.session?.status !== 'OPEN'
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (optional && empty) {
          submit({}, 'sin entrega')
          return
        }
        const value = Number(amount)
        const form = new FormData(e.currentTarget)
        submit(
          {
            payment: {
              method,
              amount: value,
              ...(method === 'CREDIT' && { installments: Number(form.get('installments')) }),
            },
            ...(method === 'CASH' && { cashSessionId: cash.data?.session?.id }),
          },
          money(value) + ' · ' + METHOD_LABEL[method],
        )
      }}
    >
      <div className="grid gap-2 sm:grid-cols-2">
        <label>
          {amountLabel}
          <input
            className={field}
            name="amount"
            type="number"
            inputMode="decimal"
            min="0.01"
            max={max}
            step="0.01"
            required={!optional}
            value={amount}
            readOnly={fixed !== undefined}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <label>
          Medio de pago
          <select
            className={field}
            value={method}
            onChange={(e) => setMethod(e.target.value as PaymentMethod)}
          >
            {methods.map((k) => (
              <option key={k} value={k}>
                {METHOD_LABEL[k]}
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

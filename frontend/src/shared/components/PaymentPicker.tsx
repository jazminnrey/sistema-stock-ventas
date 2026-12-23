import { money } from '@/shared/lib/format'
import { amountError, toCents, toField } from '@/shared/lib/money-input'
import {
  CASH_ONLY_METHODS,
  INSTALLMENTS,
  type Installments,
  installmentsText,
  METHOD_LABEL,
  METHODS,
  type PaymentMethod,
} from '@/shared/lib/payments'
import { field, optionClass, secondaryButton } from '@/shared/lib/styles'
import { cn } from '@/shared/lib/utils'

/** Un medio de pago de la venta. `amount` es lo escrito; con un solo medio no se usa (va el total). */
export interface PaymentRow {
  method: PaymentMethod
  amount: string
  installments: Installments
}

/** Hasta 4 medios por venta, sin repetir (contrato S3 §3.2, §8 #8). */
export const MAX_PAYMENTS = 4

interface Props {
  rows: PaymentRow[]
  onChange: (rows: PaymentRow[]) => void
  /** Valor de cada cuota del pago con crédito, calculado por el backend (§8 #14). */
  installmentAmount: number | null
  /** Total de la venta en centavos, para completar "Lo que falta". `null` mientras no hay preview. */
  totalCents: bigint | null
  /**
   * Hay una prenda "solo contado" en el carrito: se apagan todos menos Efectivo y QR (S4 §3.11.1). Un medio
   * que ya estaba elegido no se cambia solo; igual lo decide el backend (CASH_ONLY_ITEM).
   */
  cashOnly?: boolean
}

/**
 * Forma de pago (RF-23, RF-24). Con un medio: botones, como en HU-08. Con "Agregar otro medio" pasa a
 * filas con medio, monto y, si es crédito, las cuotas.
 */
export function PaymentPicker({
  rows,
  onChange,
  installmentAmount,
  totalCents,
  cashOnly = false,
}: Props) {
  const mixed = rows.length > 1
  const update = (index: number, change: Partial<PaymentRow>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...change } : row)))
  const used = rows.map((row) => row.method)
  const isDisabled = (m: PaymentMethod) => cashOnly && !CASH_ONLY_METHODS.includes(m)
  // Sin medios libres (por ejemplo, solo contado con efectivo y QR ya puestos) no se ofrece otro.
  const nextMethod = METHODS.find((m) => !used.includes(m) && !isDisabled(m))

  function addRow() {
    if (nextMethod) onChange([...rows, { method: nextMethod, amount: '', installments: 1 }])
  }

  /** Completa la fila con lo que falta cobrar, sin contar lo que ya tenía escrito. */
  function fillRemaining(index: number) {
    if (totalCents === null) return
    const others = rows.reduce(
      (acc, row, i) => (i === index ? acc : acc + (toCents(row.amount) ?? 0n)),
      0n,
    )
    const remaining = totalCents - others
    update(index, { amount: remaining > 0n ? toField(remaining) : '' })
  }

  const installmentButtons = (row: PaymentRow, index: number) => (
    <div
      role="group"
      aria-labelledby={`sale-installments-${index}`}
      className="flex flex-col gap-2"
    >
      <p id={`sale-installments-${index}`} className="text-sm font-semibold text-brand-ink">
        Cuotas
      </p>
      <div className="grid grid-cols-3 gap-2">
        {INSTALLMENTS.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={row.installments === n}
            onClick={() => update(index, { installments: n })}
            className={optionClass(row.installments === n)}
          >
            {installmentsText(n)}
          </button>
        ))}
      </div>
    </div>
  )

  if (!mixed) {
    const row = rows[0]
    return (
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {METHODS.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={row.method === m}
              disabled={isDisabled(m)}
              onClick={() => update(0, { method: m })}
              className={cn(optionClass(row.method === m), 'disabled:opacity-50')}
            >
              {METHOD_LABEL[m]}
            </button>
          ))}
        </div>
        {row.method === 'CREDIT' && installmentButtons(row, 0)}
        <button type="button" onClick={addRow} className={secondaryButton}>
          Agregar otro medio
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {rows.map((row, index) => {
        const error = amountError(row.amount)
        return (
          <div
            key={index}
            className="flex flex-col gap-3 rounded-xl border border-brand-line bg-white/50 p-3"
          >
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-[1_1_140px] flex-col gap-1">
                <span className="text-sm font-semibold text-brand-ink">Medio</span>
                <select
                  value={row.method}
                  onChange={(e) => update(index, { method: e.target.value as PaymentMethod })}
                  className={field}
                >
                  {METHODS.filter((m) => m === row.method || !used.includes(m)).map((m) => (
                    <option key={m} value={m} disabled={isDisabled(m) && row.method !== m}>
                      {METHOD_LABEL[m]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-[1_1_140px] flex-col gap-1">
                <span className="text-sm font-semibold text-brand-ink">Monto</span>
                <input
                  inputMode="decimal"
                  autoComplete="off"
                  value={row.amount}
                  onChange={(e) => update(index, { amount: e.target.value })}
                  aria-invalid={error !== null}
                  aria-describedby={error ? `sale-amount-error-${index}` : undefined}
                  className={field}
                />
              </label>
            </div>
            {error && (
              <p id={`sale-amount-error-${index}`} className="text-sm text-red-700">
                {error}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fillRemaining(index)}
                disabled={totalCents === null}
                className={cn(secondaryButton, 'flex-1')}
              >
                Lo que falta
              </button>
              <button
                type="button"
                onClick={() => onChange(rows.filter((_, i) => i !== index))}
                aria-label={`Quitar ${METHOD_LABEL[row.method]}`}
                className="min-h-11 rounded-xl px-3 font-semibold text-brand-dark hover:bg-brand-soft"
              >
                Quitar
              </button>
            </div>
            {row.method === 'CREDIT' && (
              <>
                {installmentButtons(row, index)}
                {installmentAmount !== null && (
                  <p className="text-sm text-brand-ink">
                    {installmentsText(row.installments)} de {money(installmentAmount)}
                  </p>
                )}
              </>
            )}
          </div>
        )
      })}
      {rows.length < MAX_PAYMENTS && nextMethod && (
        <button type="button" onClick={addRow} className={secondaryButton}>
          Agregar otro medio
        </button>
      )}
    </div>
  )
}

import { useState } from 'react'
import { apiErrorMessage } from '@/shared/api/client'
import { money } from '@/shared/lib/format'
import { alertClass, field, secondaryButton } from '@/shared/lib/styles'
import { Abono } from './Abono'
import { useQuote, useRecords, type Customer, type Kind } from './api'
import { useConfirmed } from './Operation'

/**
 * Seña o venta a cuenta desde Nueva venta (contrato S7, Cuentas): elegir o registrar la clienta, ver el
 * total que calcula el backend y cobrar la seña o la entrega. Los textos de los botones son los de la demo.
 */
export function BookingPanel({
  kind,
  items,
  onDone,
}: {
  kind: Kind
  items: { variantId: number; quantity: number }[]
  onDone: (message: string) => void
}) {
  const account = kind === 'ACCOUNT'
  const customers = useRecords<Customer>('/customers', true)
  const quote = useQuote(kind, items)
  const [customerId, setCustomerId] = useState(0)
  const [search, setSearch] = useState('')
  // Al guardar la clienta, el formulario se vuelve a montar: cerrado y vacío.
  const [formKey, setFormKey] = useState(0)
  const op = useConfirmed((r, cmd) => {
    if (cmd.path === '/customers') {
      setCustomerId(r.id)
      setSearch('')
      setFormKey((k) => k + 1)
      return
    }
    setCustomerId(0)
    onDone(
      account
        ? r.status === 'PAID'
          ? 'Venta a cuenta #' + r.id + ' pagada completa.'
          : 'Anotado a la cuenta (#' + r.id + '). Falta ' + money(r.balance ?? 0) + '.'
        : 'Seña #' + r.id + ' guardada. Falta ' + money(r.balance ?? 0) + '.',
    )
  })
  const customer = customers.data?.find((c) => c.id === customerId)
  const text = search.trim().toLowerCase()
  const options = (customers.data ?? []).filter(
    (c) => c.id === customerId || (c.name + ' ' + (c.phone ?? '')).toLowerCase().includes(text),
  )

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted">
        {account
          ? 'Fiado a precio de tarjeta. La prenda se lleva hoy, el stock baja y el saldo queda en la cuenta de la clienta.'
          : 'Con una seña, la prenda queda apartada: no se puede vender a otra persona. El resto se cobra en Cuentas y señas.'}
      </p>
      <label>
        Buscar clienta
        <input
          className={field}
          value={search}
          placeholder="Nombre o teléfono"
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <select
        aria-label="Clienta"
        className={field}
        value={customerId}
        onChange={(e) => setCustomerId(Number(e.target.value))}
      >
        <option value={0}>Elegí una clienta</option>
        {options.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
            {c.phone && ' · ' + c.phone}
          </option>
        ))}
      </select>
      <details key={formKey}>
        <summary className="cursor-pointer font-semibold">Registrar clienta</summary>
        <form
          className="mt-3 grid gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            const form = new FormData(e.currentTarget)
            const name = String(form.get('name')).trim()
            const phone = String(form.get('phone')).trim()
            op.submit(
              '/customers',
              { name, ...(phone && { phone }) },
              'Registrar a ' + name + (phone ? ' · ' + phone : ''),
            )
          }}
        >
          <label>
            Nombre
            <input required className={field} name="name" maxLength={100} />
          </label>
          <label>
            Teléfono (opcional)
            <input type="tel" className={field} name="phone" maxLength={40} />
          </label>
          <button className={secondaryButton}>Guardar clienta</button>
        </form>
      </details>

      <div aria-live="polite" className="border-t border-brand-line/70 pt-4">
        {items.length === 0 ? (
          <p className="text-muted">El total aparece cuando agregás prendas.</p>
        ) : quote.isError ? (
          <p role="alert" className={alertClass}>
            {apiErrorMessage(quote.error)}
          </p>
        ) : !quote.data ? (
          <p className="text-muted">Calculando…</p>
        ) : (
          <p className="flex justify-between gap-3 text-xl font-bold text-brand-ink">
            <span>{account ? 'Total a cuenta' : 'Total acordado'}</span>
            <span className="whitespace-nowrap">{money(quote.data.total)}</span>
          </p>
        )}
      </div>

      {op.action.isError && !op.pending && (
        <p role="alert" className={alertClass}>
          {apiErrorMessage(op.action.error)}
        </p>
      )}
      {quote.data &&
        (customer ? (
          <Abono
            key={kind + quote.data.total}
            max={quote.data.total}
            optional={account}
            amountLabel={account ? 'Entrega (opcional)' : 'Seña'}
            label={account ? 'Anotar a cuenta' : 'Apartar con seña'}
            submit={(payment, info) =>
              op.submit(
                '',
                { kind, customerId, items, total: quote.data.total, ...payment },
                customer.name +
                  (account ? ' · A cuenta ' : ' · Seña sobre ') +
                  money(quote.data.total) +
                  ' · ' +
                  (account ? 'Entrega: ' : 'Recibís ') +
                  info,
              )
            }
          />
        ) : (
          <p className="text-muted">Elegí o registrá una clienta para continuar.</p>
        ))}
      {op.dialog}
    </div>
  )
}

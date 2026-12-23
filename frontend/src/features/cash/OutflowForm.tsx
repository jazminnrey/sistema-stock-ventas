import { useState } from 'react'
import { field, primaryButton } from '@/shared/lib/styles'
import { money } from '@/shared/lib/format'
import { Amount, Reason } from './OpenShift'
import type { Submit } from './types'
export function OutflowForm({
  sessionId,
  expense,
  reserve,
  submit,
}: {
  sessionId: number
  expense: boolean
  reserve: boolean
  submit: Submit
}) {
  const [source, setSource] = useState('DRAWER')
  const title = expense ? 'Registrar gasto' : 'Registrar retiro'
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget),
          amount = Number(data.get('amount'))
        submit(
          'outflows',
          {
            sessionId,
            kind: expense ? 'EXPENSE' : 'WITHDRAWAL',
            source,
            amount,
            reason: data.get('reason'),
          },
          title + ' de ' + money(amount) + (source === 'DRAWER' ? ' de caja' : ' del chanchito'),
        )
      }}
    >
      <p>
        {expense
          ? 'Para un pago del local.'
          : 'Para dinero que sale del local, por ejemplo si lo llevás a casa.'}
      </p>
      <label className="grid gap-1">
        Origen
        <select className={field} value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="DRAWER">Caja</option>
          {reserve && <option value="RESERVE">Chanchito</option>}
        </select>
      </label>
      <Amount label="Importe" />
      <Reason />
      <button className={primaryButton}>{title}</button>
    </form>
  )
}

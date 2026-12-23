import { useState } from 'react'
import { field, primaryButton } from '@/shared/lib/styles'
import { money } from '@/shared/lib/format'
import type { Submit } from './types'

export function Amount({ label, zero = false }: { label: string; zero?: boolean }) {
  return (
    <label className="grid gap-1 text-sm font-semibold">
      {label}
      <input
        required
        name="amount"
        type="number"
        inputMode="decimal"
        step="0.01"
        min={zero ? 0 : 0.01}
        max="9999999999.99"
        className={field}
        placeholder="$ 0"
      />
    </label>
  )
}
export function Reason() {
  return (
    <label className="grid gap-1 text-sm font-semibold">
      Motivo
      <input name="reason" className={field} required pattern=".*\S.*" maxLength={250} />
    </label>
  )
}
export function OpenShift({ submit, reason }: { submit: Submit; reason: boolean }) {
  const [shift, setShift] = useState('MORNING')
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        const counted = Number(data.get('amount'))
        submit(
          'sessions',
          { shift, counted, ...(reason ? { reason: data.get('reason') } : {}) },
          'Abrir el turno de la ' +
            (shift === 'MORNING' ? 'mañana' : 'tarde') +
            ' con ' +
            money(counted),
        )
      }}
    >
      <h2 className="text-xl font-semibold">Abrir caja</h2>
      <label className="grid gap-1 text-sm font-semibold">
        Turno
        <select className={field} value={shift} onChange={(e) => setShift(e.target.value)}>
          <option value="MORNING">Mañana</option>
          <option value="AFTERNOON">Tarde</option>
        </select>
      </label>
      <Amount zero label="Efectivo contado en caja" />
      {reason && <Reason />}
      <button className={primaryButton}>Abrir caja</button>
    </form>
  )
}

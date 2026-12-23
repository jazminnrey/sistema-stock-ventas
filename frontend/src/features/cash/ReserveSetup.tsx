import { primaryButton } from '@/shared/lib/styles'
import { money } from '@/shared/lib/format'
import { Amount } from './OpenShift'
import type { Submit } from './types'

export function ReserveSetup({ submit }: { submit: Submit }) {
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        const amount = Number(new FormData(e.currentTarget).get('amount'))
        submit('reserve', { amount }, 'Inicializar el chanchito por única vez con ' + money(amount))
      }}
    >
      <h2 className="text-xl font-semibold">Inicializar chanchito</h2>
      <p>Contá solo la reserva. Ingresá 0 si está vacía. Este importe se registra una sola vez.</p>
      <Amount zero label="Efectivo del chanchito" />
      <button className={primaryButton}>Inicializar chanchito</button>
    </form>
  )
}

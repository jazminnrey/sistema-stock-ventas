import { primaryButton } from '@/shared/lib/styles'
import { money } from '@/shared/lib/format'
import { Amount, Reason } from './OpenShift'
import type { Submit } from './types'
export function TransferForm({
  sessionId,
  back,
  submit,
}: {
  sessionId: number
  back: boolean
  submit: Submit
}) {
  const route = back ? 'del chanchito a caja' : 'de caja al chanchito'
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget),
          amount = Number(data.get('amount'))
        submit(
          'transfers',
          {
            sessionId,
            source: back ? 'RESERVE' : 'DRAWER',
            destination: back ? 'DRAWER' : 'RESERVE',
            amount,
            reason: data.get('reason'),
          },
          'Pasar ' + money(amount) + ' ' + route,
        )
      }}
    >
      <p>Movés efectivo {route}. El total del local se mantiene.</p>
      <Amount label="Importe" />
      <Reason />
      <button className={primaryButton}>Pasar {route}</button>
    </form>
  )
}

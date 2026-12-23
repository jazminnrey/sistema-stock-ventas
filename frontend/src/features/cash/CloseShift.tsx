import { useState } from 'react'
import { money, formatDateTime } from '@/shared/lib/format'
import { METHOD_LABEL } from '@/shared/lib/payments'
import { primaryButton, secondaryButton } from '@/shared/lib/styles'
import { Reason, Amount } from './OpenShift'
import type { Submit, Shift } from './types'
export function CloseShift({
  session,
  owner,
  submit,
}: {
  session: Shift
  owner: boolean
  submit: Submit
}) {
  const [again, setAgain] = useState(false)
  // El botón "Cerrar caja" se habilita recién cuando escribieron el total contado.
  const [typed, setTyped] = useState(false)
  const attempt = session.pendingClose
  const base = 'sessions/' + session.id + '/'
  return (
    <div className="grid gap-3">
      {attempt && (
        <>
          <h2 className="text-xl font-semibold">Cierre en revisión</h2>
          <p>
            {attempt.countedBy.name} · {formatDateTime(attempt.countedAt)}
          </p>
          <p>
            Contado {money(attempt.counted)} · Esperado {money(attempt.expected)}
          </p>
          <p className="font-bold text-red-800">Diferencia {money(attempt.difference)}</p>
          <p>Los movimientos de efectivo están pausados hasta resolver el cierre.</p>
          {attempt.reason ? (
            <>
              <p>Motivo · {attempt.reason}</p>
              {owner ? (
                <button
                  type="button"
                  className={primaryButton}
                  onClick={() =>
                    submit(
                      base + 'approve',
                      { attemptId: attempt.attemptId },
                      'Autorizar cierre con diferencia de ' + money(attempt.difference),
                    )
                  }
                >
                  Autorizar cierre
                </button>
              ) : (
                <p>Falta la autorización de la jefa.</p>
              )}
              {!again && (
                <button type="button" className={secondaryButton} onClick={() => setAgain(true)}>
                  Volver a contar
                </button>
              )}
            </>
          ) : (
            <form
              className="grid gap-3"
              onSubmit={(e) => {
                e.preventDefault()
                submit(
                  base + 'justify',
                  {
                    attemptId: attempt.attemptId,
                    reason: new FormData(e.currentTarget).get('reason'),
                  },
                  'Enviar el motivo a la jefa',
                )
              }}
            >
              <Reason />
              <button className={primaryButton}>Enviar a la jefa</button>
            </form>
          )}
        </>
      )}
      {(!attempt || again) && (
        <form
          id="cerrar-caja"
          className="grid gap-3"
          onInput={(e) => {
            const input = e.currentTarget.elements.namedItem('amount') as HTMLInputElement | null
            setTyped(!!input && input.value.trim() !== '')
          }}
          onSubmit={(e) => {
            e.preventDefault()
            const counted = Number(new FormData(e.currentTarget).get('amount'))
            submit(
              base + 'close',
              { counted },
              'Cerrar el turno con ' + money(counted) + ' contados en la caja',
            )
          }}
        >
          <h2 className="text-xl font-semibold">Cierre del turno</h2>
          <p className="text-sm">
            Contá los billetes y monedas que hay en la caja (sin el chanchito). Lo cobrado por
            transferencia, QR, débito o crédito no está en la caja: no lo sumes.
          </p>
          {session.otherMethods.length > 0 && (
            <div className="rounded-xl border border-brand-line p-3 text-sm">
              <p className="font-semibold">Cobrado por otros medios en este turno (no se cuenta)</p>
              <ul className="mt-1 grid gap-0.5">
                {session.otherMethods.map((m) => (
                  <li key={m.method} className="flex justify-between gap-3">
                    <span>{METHOD_LABEL[m.method]}</span>
                    <span>{money(m.total)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Amount zero label="Total contado en la caja" />
          <button className={primaryButton} disabled={!typed}>
            Cerrar caja
          </button>
        </form>
      )}
    </div>
  )
}

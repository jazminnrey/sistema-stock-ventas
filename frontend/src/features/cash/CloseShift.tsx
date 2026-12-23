import { useState } from 'react'
import { money, formatDateTime } from '@/shared/lib/format'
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
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            const counted = Number(new FormData(e.currentTarget).get('amount'))
            submit(
              base + 'close',
              { counted },
              'Cerrar el turno con ' + money(counted) + ' contados en caja',
            )
          }}
        >
          <p>Contá solo la caja. Dejá aparte el chanchito.</p>
          <Amount zero label="Efectivo contado" />
          <button className={primaryButton}>Cerrar caja</button>
        </form>
      )}
    </div>
  )
}

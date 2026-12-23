import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useSession } from '@/features/auth/session-context'
import { apiErrorCode, apiErrorMessage } from '@/shared/api/client'
import { formatDateTime, money } from '@/shared/lib/format'
import { card, primaryButton, secondaryButton, alertClass, optionClass } from '@/shared/lib/styles'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/shared/components/ui/dialog'
import { useCash, useCashAction } from './api'
import { OpenShift } from './OpenShift'
import { CloseShift } from './CloseShift'
import { ReserveSetup } from './ReserveSetup'
import { CashAlerts } from './CashAlerts'
import { OutflowForm } from './OutflowForm'
import { TransferForm } from './TransferForm'
import type { Command, Submit } from './types'
const actions = ['Registrar retiro', 'Registrar gasto', 'Pasar al chanchito', 'Volver a caja']
export function CashPage() {
  const owner = useSession().user?.role === 'OWNER'
  const query = useCash()
  const action = useCashAction()
  const [command, setCommand] = useState<Command | null>(null)
  const [choice, setChoice] = useState('')
  const [notice, setNotice] = useState('')
  const [needReason, setNeedReason] = useState(false)
  const [lost, setLost] = useState(false)
  // Desde el botón "Cerrar caja" del inicio se llega con ?accion=cerrar: bajamos hasta el cierre.
  const [params] = useSearchParams()
  const closing = params.get('accion') === 'cerrar'
  const ready = !!query.data?.session
  useEffect(() => {
    if (!closing || !ready) return
    const form = document.getElementById('cerrar-caja')
    form?.scrollIntoView({ block: 'center' })
    form?.querySelector('input')?.focus()
  }, [closing, ready])
  const data = query.data,
    s = data?.session
  const submit: Submit = (path, body, summary) => {
    setNotice('')
    action.reset()
    setCommand({ path, body, summary, requestId: crypto.randomUUID() })
  }
  function confirm() {
    if (!command || action.isPending) return
    action.mutate(command, {
      onSuccess: (result) => {
        setLost(false)
        setCommand(null)
        setChoice('')
        setNeedReason(false)
        setNotice(
          result.status === 'NEEDS_REASON'
            ? 'El conteo difiere. Explicá el motivo.'
            : result.status === 'CLOSED'
              ? 'Caja cerrada.'
              : command.summary + ' · Listo',
        )
      },
      onError: (err) => {
        const code = apiErrorCode(err)
        if (!code || code === 'INTERNAL_ERROR') {
          setLost(true)
          return
        }
        setLost(false)
        setCommand(null)
        if (code === 'CASH_OPENING_REASON_REQUIRED') setNeedReason(true)
      },
    })
  }
  if (query.isPending) return <p>Consultando caja…</p>
  if (!data || query.isError)
    return (
      <button className={secondaryButton} onClick={() => void query.refetch()}>
        No se pudo consultar la caja. Reintentar
      </button>
    )
  if (!data.enabled) return <p>Caja todavía no está habilitada.</p>
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-5 text-brand-ink">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="page-title">Caja del día</h1>
        <Link to="/caja/historial" className="font-semibold underline">
          Ver historial de caja
        </Link>
      </div>
      {notice && (
        <p role="status" className={card}>
          {notice}
        </p>
      )}
      {action.isError && !command && (
        <p role="alert" className={alertClass}>
          {apiErrorMessage(action.error)}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className={card}>
          <p className="text-sm font-semibold">Esperado en la caja (billetes y monedas)</p>
          <strong className="font-serif text-3xl">
            {s ? money(s.expected) : 'Sin turno abierto'}
          </strong>
        </div>
        {owner && data.reserveInitialized && data.reserveAmount != null && (
          <div className={card}>
            <p className="text-sm font-semibold">Chanchito</p>
            <strong className="font-serif text-3xl">{money(data.reserveAmount)}</strong>
          </div>
        )}
      </div>
      <div className={card}>
        {!s ? (
          <OpenShift reason={needReason} submit={submit} />
        ) : (
          <div className="grid gap-4" key={s.id}>
            <div>
              <h2 className="font-serif text-xl font-semibold">
                Turno {s.shift === 'MORNING' ? 'mañana' : 'tarde'}
              </h2>
              <p className="text-sm">
                {s.openedBy.name} · {formatDateTime(s.openedAt)} · Inicial {money(s.openingCount)}
              </p>
            </div>
            {s.status === 'OPEN' && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {actions.map((a, i) =>
                  // Los pases con el chanchito aparecen recién cuando la jefa lo configuró.
                  (i >= 2 && !data.reserveInitialized) || (i === 3 && !owner) ? null : (
                    <button
                      type="button"
                      key={a}
                      className={optionClass(a === choice)}
                      onClick={() => {
                        setChoice(choice === a ? '' : a)
                        setNotice('')
                        action.reset()
                      }}
                    >
                      {a}
                    </button>
                  ),
                )}
              </div>
            )}
            {s.pendingClose ? null : choice === actions[0] || choice === actions[1] ? (
              <OutflowForm
                key={choice}
                sessionId={s.id}
                expense={choice === actions[1]}
                reserve={data.reserveInitialized}
                submit={submit}
              />
            ) : choice === actions[2] || choice === actions[3] ? (
              <TransferForm
                key={choice}
                sessionId={s.id}
                back={choice === actions[3]}
                submit={submit}
              />
            ) : null}
            <hr className="border-brand-line" />
            <CloseShift
              session={s}
              owner={owner}
              submit={submit}
              key={s.pendingClose?.attemptId ?? 0}
            />
          </div>
        )}
      </div>
      {owner && !data.reserveInitialized && (
        // El chanchito se configura una sola vez, al empezar a usar el sistema. No frena la caja.
        <details className={card}>
          <summary className="cursor-pointer font-semibold">
            Configurar el chanchito (se hace una sola vez)
          </summary>
          <div className="mt-4">
            <ReserveSetup submit={submit} />
          </div>
        </details>
      )}
      {owner && <CashAlerts submit={submit} />}
      {command && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !lost && !action.isPending) setCommand(null)
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Revisá la operación</DialogTitle>
              <DialogDescription>{command.summary}</DialogDescription>
            </DialogHeader>
            {typeof command.body.reason === 'string' && (
              <p className="break-words">{command.body.reason}</p>
            )}
            {lost && (
              <p role="alert">
                No se pudo verificar el resultado. Reintentá este mismo pedido para evitar
                duplicados.
              </p>
            )}
            <DialogFooter>
              {!lost && (
                <button
                  disabled={action.isPending}
                  className={secondaryButton}
                  onClick={() => setCommand(null)}
                >
                  Cancelar
                </button>
              )}
              <button className={primaryButton} disabled={action.isPending} onClick={confirm}>
                {action.isPending ? 'Guardando…' : lost ? 'Reintentar' : 'Confirmar'}
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </section>
  )
}

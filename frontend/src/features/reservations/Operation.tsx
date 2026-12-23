import { useState } from 'react'
import { apiErrorCode } from '@/shared/api/client'
import { primaryButton, secondaryButton } from '@/shared/lib/styles'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/shared/components/ui/dialog'
import { useOperation, type Command } from './api'

export type Result = {
  id: number
  status?: string
  balance?: number
  creditId?: number
  saleId?: number
  debt?: number
}
export type Submit = (path: string, body: Record<string, unknown>, summary: string) => void

/**
 * Pedir confirmación antes de guardar y reintentar el mismo pedido (mismo requestId) si no se sabe si se
 * guardó. Lo usan la pantalla de Cuentas y señas y el panel de Nueva venta.
 */
export function useConfirmed(onSuccess: (r: Result, cmd: Command) => void) {
  const action = useOperation()
  const [command, setCommand] = useState<Command | null>(null)
  const [lost, setLost] = useState(false)
  const submit: Submit = (path, data, summary) => {
    action.reset()
    setCommand({ path, data: { ...data, requestId: crypto.randomUUID() }, summary })
  }
  function confirm() {
    if (!command || action.isPending) return
    action.mutate(command, {
      onSuccess: (r) => {
        setCommand(null)
        setLost(false)
        onSuccess(r, command)
      },
      onError: (err) => {
        const code = apiErrorCode(err)
        if (!code || code === 'INTERNAL_ERROR') {
          setLost(true)
          return
        }
        setCommand(null)
        setLost(false)
      },
    })
  }
  const dialog = command && (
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
        {lost && <p role="alert">No se pudo confirmar el resultado. Reintentá el mismo pedido.</p>}
        <DialogFooter>
          {!lost && (
            <button
              className={secondaryButton}
              disabled={action.isPending}
              onClick={() => setCommand(null)}
            >
              Volver
            </button>
          )}
          <button disabled={action.isPending} className={primaryButton} onClick={confirm}>
            {action.isPending ? 'Guardando…' : lost ? 'Reintentar' : 'Confirmar'}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
  return { submit, dialog, action, pending: !!command }
}

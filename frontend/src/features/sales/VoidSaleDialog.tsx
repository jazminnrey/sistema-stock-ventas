import { useState } from 'react'
import { apiErrorMessage } from '@/shared/api/client'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'
import { cn } from '@/shared/lib/utils'
import { useVoidSale } from './api'
import { alertClass, field, primaryButton, secondaryButton } from './styles'

interface Props {
  saleId: number
  onVoided: () => void
  onClose: () => void
}

/**
 * Anular una venta (RF-25; contrato S3 §3.5). Solo la jefa; el backend igual lo controla (403). Se anula la
 * venta entera (§8 #11).
 */
export function VoidSaleDialog({ saleId, onVoided, onClose }: Props) {
  const [reason, setReason] = useState('')
  const voidSale = useVoidSale(saleId)
  const trimmed = reason.trim()

  function confirm() {
    if (!trimmed) return
    voidSale.mutate(trimmed, { onSuccess: onVoided })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !voidSale.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¿Anular la venta #{saleId}?</DialogTitle>
          <DialogDescription>
            Las prendas vuelven al stock y la venta queda marcada como anulada. No se puede
            deshacer.
          </DialogDescription>
        </DialogHeader>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold text-brand-ink">Motivo</span>
          <input
            autoFocus
            maxLength={200}
            placeholder="Ej.: cambio de talle, error de carga"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && confirm()}
            className={field}
          />
        </label>
        {/* Si ya estaba anulada (otra pestaña), el detalle se actualiza solo: useVoidSale invalida. */}
        {voidSale.isError && (
          <p role="alert" className={alertClass}>
            {apiErrorMessage(voidSale.error)}
          </p>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <button type="button" disabled={voidSale.isPending} className={secondaryButton}>
              Cancelar
            </button>
          </DialogClose>
          <button
            type="button"
            onClick={confirm}
            disabled={!trimmed || voidSale.isPending}
            className={cn(primaryButton)}
          >
            {voidSale.isPending ? 'Anulando…' : 'Anular venta'}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

import { useCash } from '@/features/cash/api'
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
import { alertClass, field, primaryButton, secondaryButton } from '@/shared/lib/styles'

interface Props {
  /** Se pagó con saldo a favor: al anular, vuelve (contrato S5 §7). */
  hasStoreCredit: boolean
  hasCash: boolean
  saleId: number
  onVoided: () => void
  onClose: () => void
}

/**
 * Anular una venta (RF-25; contrato S3 §3.5). Solo la jefa; el backend igual lo controla (403). Se anula la
 * venta entera (§8 #11).
 */
export function VoidSaleDialog({ hasStoreCredit, hasCash, saleId, onVoided, onClose }: Props) {
  const [reason, setReason] = useState('')
  const voidSale = useVoidSale(saleId)
  const trimmed = reason.trim()
  const cash = useCash()
  const [answer, setAnswer] = useState('')
  const [review, setReview] = useState(false)
  const ask = hasCash && cash.data?.enabled

  function confirm() {
    if (!trimmed) return
    voidSale.mutate(
      {
        reason: trimmed,
        ...(ask && { requestId: crypto.randomUUID(), fictitiousCashPayment: answer === 'yes' }),
      },
      {
        onSuccess: (result) => {
          if ('review' in result) setReview(true)
          else onVoided()
        },
      },
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !voidSale.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¿Anular la venta #{saleId}?</DialogTitle>
          <DialogDescription>
            {ask
              ? 'Si requiere revisión, la venta y el stock quedan sin cambios. La anulación confirmada devuelve las prendas al stock.'
              : 'Las prendas vuelven al stock y la venta queda marcada como anulada. No se puede deshacer.'}
            {hasStoreCredit &&
              ' El saldo a favor que se usó vuelve a la clienta, con el mismo vencimiento.'}
          </DialogDescription>
        </DialogHeader>
        {ask && (
          <label>
            ¿El efectivo se registró por error y nunca ingresó?
            <select className={field} value={answer} onChange={(e) => setAnswer(e.target.value)}>
              <option value="">Elegí una opción</option>
              <option value="yes">Sí, el cobro fue ficticio</option>
              <option value="no">No, requiere revisión</option>
            </select>
          </label>
        )}
        {review && (
          <p role="status" className={alertClass}>
            Pendiente de revisión en Caja. La venta sigue vigente y el stock no cambió.
          </p>
        )}
        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold text-brand-ink">Motivo</span>
          <input
            autoFocus
            maxLength={200}
            placeholder="Ej.: error de carga"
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
              {review ? 'Cerrar' : 'Cancelar'}
            </button>
          </DialogClose>
          <button
            type="button"
            onClick={confirm}
            disabled={
              !trimmed ||
              voidSale.isPending ||
              review ||
              (hasCash && !cash.data) ||
              (ask && !answer)
            }
            className={cn(primaryButton)}
          >
            {voidSale.isPending ? 'Anulando…' : 'Anular venta'}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

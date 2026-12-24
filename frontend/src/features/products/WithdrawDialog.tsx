import { useState } from 'react'
import type { ProductOwner } from '@/shared/api/catalog'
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
import { useWithdraw } from './api'
import { Field } from './Field'
import { describedBy, errorClass, ghostButton, inputClass, primaryButton } from './styles'

interface Props {
  product: ProductOwner
  onDone: (message: string) => void
  onClose: () => void
}

/** El motivo es obligatorio en el historial (contrato S4 §3.1): si la jefa no escribe nada, va este. */
const DEFAULT_REASON = 'Se la llevó sin pagar'

/** La jefa se lleva una prenda: baja el stock y queda en el historial, sin venta ni caja (HU-12). */
export function WithdrawDialog({ product, onDone, onClose }: Props) {
  const withdraw = useWithdraw()
  const variants = product.variants.filter((v) => v.active && v.stock > 0)
  const [variantId, setVariantId] = useState<number | null>(null)
  const [quantity, setQuantity] = useState('1')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string>()

  const selected = variants.find((v) => v.id === variantId) ?? variants[0]

  function save() {
    if (!selected) return
    const n = Number(quantity.trim())
    if (!/^\d+$/.test(quantity.trim()) || n < 1 || n > 999) {
      setError('La cantidad tiene que ser un entero de 1 a 999')
      return
    }
    setError(undefined)
    withdraw.mutate(
      { variantId: selected.id, quantity: n, reason: note.trim() || DEFAULT_REASON },
      {
        onSuccess: () =>
          onDone(
            `Listo: ${n === 1 ? 'se descontó 1 unidad' : `se descontaron ${n} unidades`} del stock, sin cobrar.`,
          ),
      },
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¿Te llevás {product.name}?</DialogTitle>
          <DialogDescription>
            Baja del stock sin cobrarse: no suma a las ventas ni a la caja. Queda anotado en el
            historial, que también ven las empleadas.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-2">
            <Field id="withdraw-variant" label="Talle" className="min-w-0 sm:flex-1">
              <select
                id="withdraw-variant"
                className={inputClass}
                value={selected?.id ?? ''}
                onChange={(e) => setVariantId(Number(e.target.value))}
              >
                {variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.size.label}
                    {v.color && ` · ${v.color}`} (quedan {v.stock})
                  </option>
                ))}
              </select>
            </Field>
            <Field id="withdraw-quantity" label="Cantidad" error={error} className="sm:w-28">
              <input
                inputMode="numeric"
                autoComplete="off"
                className={inputClass}
                {...describedBy('withdraw-quantity', error)}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </Field>
          </div>
          <Field id="withdraw-note" label="Nota (opcional)">
            <input
              id="withdraw-note"
              autoComplete="off"
              maxLength={200}
              placeholder="Ej.: para un regalo"
              className={inputClass}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
          {withdraw.isError && (
            <p role="alert" className={errorClass}>
              {apiErrorMessage(withdraw.error)}
            </p>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <button type="button" className={ghostButton}>
                Cancelar
              </button>
            </DialogClose>
            <button
              type="submit"
              disabled={withdraw.isPending || !selected}
              className={primaryButton}
            >
              {withdraw.isPending ? 'Guardando…' : 'Descontar del stock'}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'
import { ghostButton, primaryButton } from './styles'

interface Props {
  name: string
  pending: boolean
  onConfirm: () => void
  onClose: () => void
}

/** Confirmación de la baja de una prenda (RF-09). */
export function DeactivateProductDialog({ name, pending, onConfirm, onClose }: Props) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¿Dar de baja {name}?</DialogTitle>
          <DialogDescription>
            Las empleadas dejan de verla. Podés reactivarla cuando quieras.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <button type="button" className={ghostButton}>
              Cancelar
            </button>
          </DialogClose>
          <button type="button" disabled={pending} className={primaryButton} onClick={onConfirm}>
            Dar de baja
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

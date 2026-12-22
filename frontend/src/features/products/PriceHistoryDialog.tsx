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
import { formatDateTime, money, percent, quantityPricesText } from '@/shared/lib/format'
import { usePriceHistory } from './api'
import { errorClass, ghostButton } from './styles'
import type { PriceHistoryRow } from './types'

interface Props {
  productId: number
  name: string
  onClose: () => void
}

/** "Ver historial de precios" (RF-20, CA-04.5): una tarjeta por cambio, la más nueva arriba. */
export function PriceHistoryDialog({ productId, name, onClose }: Props) {
  const history = usePriceHistory(productId)

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Historial de precios</DialogTitle>
          <DialogDescription>{name}</DialogDescription>
        </DialogHeader>

        {history.isPending && <p className="text-muted">Cargando…</p>}
        {history.isError && (
          <p role="alert" className={errorClass}>
            {apiErrorMessage(history.error)}
          </p>
        )}
        {history.data && (
          <ol className="flex flex-col gap-2">
            {history.data.map((row, i) => (
              <HistoryCard key={`${row.changedAt}-${i}`} row={row} />
            ))}
          </ol>
        )}

        <DialogFooter>
          <DialogClose asChild>
            <button type="button" className={ghostButton}>
              Cerrar
            </button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function HistoryCard({ row }: { row: PriceHistoryRow }) {
  return (
    <li className="rounded-xl border border-brand-line bg-white/50 p-3">
      <p className="text-sm text-muted">
        {formatDateTime(row.changedAt)} · {row.changedBy.name}
      </p>
      <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted">Costo</dt>
        <dd>{row.cost === null ? 'Sin costo' : money(row.cost)}</dd>
        <dt className="text-muted">Efectivo</dt>
        <dd>{money(row.cashPrice)}</dd>
        <dt className="text-muted">Tarjeta</dt>
        <dd>
          {/* Sin precio tarjeta: la prenda era "solo contado" (HU-29, decisión de jazmin). */}
          {row.cardPrice === null || row.cardSurchargePct === null ? (
            'Solo contado'
          ) : (
            <>
              {money(row.cardPrice)} (+{percent(row.cardSurchargePct)}%)
            </>
          )}
        </dd>
        <dt className="text-muted">Promo</dt>
        <dd>{row.promoPrice === null ? 'Sin promo' : money(row.promoPrice)}</dd>
        <dt className="text-muted">Por cantidad</dt>
        <dd>
          {row.quantityPrices.length === 0
            ? 'Sin precios por cantidad'
            : quantityPricesText(row.quantityPrices)}
        </dd>
      </dl>
    </li>
  )
}

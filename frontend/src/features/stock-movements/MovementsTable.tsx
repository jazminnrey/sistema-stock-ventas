import { Link } from 'react-router'
import { formatDateTime } from '@/shared/lib/format'
import { cn } from '@/shared/lib/utils'
import { movementLabel, signed, sizeAndColor } from './labels'
import type { StockMovement } from './types'

interface Props {
  items: StockMovement[]
  dimmed: boolean
}

/**
 * Tabla del historial como la demo (`id="v-historial"`): Fecha, Prenda (talle), Movimiento, Cant., Quién,
 * Motivo. En el celular, una lista. Una venta o anulación lleva al detalle de la venta (§2.1);
 * una devolución o entrega, al del cambio (HU-26).
 */
export function MovementsTable({ items, dimmed }: Props) {
  if (items.length === 0) {
    return <p className="p-6 text-center text-muted">No hay movimientos con esos filtros.</p>
  }

  return (
    <div className={cn(dimmed && 'opacity-60')}>
      {/* Computadora: tabla. */}
      <table className="hidden w-full md:table">
        <thead className="border-b border-brand-line/70">
          <tr className="text-left text-sm font-bold text-brand-ink">
            <th scope="col" className="px-4 py-3">
              Fecha
            </th>
            <th scope="col" className="px-4 py-3">
              Prenda
            </th>
            <th scope="col" className="px-4 py-3">
              Movimiento
            </th>
            <th scope="col" className="px-4 py-3 text-right">
              Cant.
            </th>
            <th scope="col" className="px-4 py-3">
              Quién
            </th>
            <th scope="col" className="px-4 py-3">
              Motivo
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((m) => (
            <tr key={m.id} className="border-b border-brand-line/70 align-top last:border-0">
              <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(m.createdAt)}</td>
              <td className="px-4 py-3">
                <Garment m={m} />
              </td>
              <td className="px-4 py-3">
                <Movement m={m} />
              </td>
              <td className="px-4 py-3 text-right">
                <Quantity m={m} />
              </td>
              <td className="px-4 py-3">{m.user.name}</td>
              <td className="px-4 py-3">{m.reason ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Celular: lista. */}
      <ul className="divide-y divide-brand-line/60 md:hidden">
        {items.map((m) => (
          <li key={m.id} className="flex justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p>
                <Garment m={m} />
              </p>
              <p className="text-sm text-muted">
                <Movement m={m} /> · {m.user.name} · {formatDateTime(m.createdAt)}
              </p>
              <p className="text-sm text-muted">{m.reason ?? '—'}</p>
            </div>
            <p className="shrink-0 text-right">
              <Quantity m={m} />
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Garment({ m }: { m: StockMovement }) {
  return (
    <>
      <span className="text-brand-ink">{m.product.name}</span>{' '}
      <span className="text-sm text-muted">
        ({sizeAndColor(m.variant.size.label, m.variant.color)})
      </span>
    </>
  )
}

function Movement({ m }: { m: StockMovement }) {
  const label = movementLabel(m)
  const to = m.sale ? `/ventas/${m.sale.id}` : m.exchange && `/cambios/${m.exchange.id}`
  if (!to) return <>{label}</>
  return (
    <Link to={to} className="font-semibold text-brand-dark underline underline-offset-2">
      {label}
    </Link>
  )
}

/** + en verde y − en rojo, como la demo; el signo es la señal, el color acompaña. */
function Quantity({ m }: { m: StockMovement }) {
  return (
    <span
      className={cn(
        'font-semibold whitespace-nowrap',
        m.quantity > 0 ? 'text-green-700' : 'text-red-700',
      )}
    >
      {signed(m.quantity)}
    </span>
  )
}

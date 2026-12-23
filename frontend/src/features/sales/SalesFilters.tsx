import { todayInArgentina } from '@/shared/lib/format'
import { METHOD_LABEL, METHODS, type PaymentMethod } from '@/shared/lib/payments'
import { useSellers } from './api'
import type { SalesFilters as Filters } from './filters'
import { CHANNEL_OPTIONS, STATUS_OPTIONS } from './labels'
import { field } from '@/shared/lib/styles'
import type { SaleChannel, SaleStatus } from './types'

interface Props {
  value: Filters
  onChange: (value: Filters) => void
  /** Vendedora solo la ve la jefa: la lista sale de GET /users, que es de la jefa (decisión de jazmin). */
  isOwner: boolean
}

const label = 'text-sm font-semibold text-brand-ink'

/** Filtros del historial de ventas (contrato S4 §3.3, HU-13): fechas, vendedora, medio, origen y estado. */
export function SalesFilters({ value, onChange, isOwner }: Props) {
  const set = (patch: Partial<Filters>) => onChange({ ...value, ...patch })
  const today = todayInArgentina()
  const sellers = useSellers(isOwner)

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      <label className="flex flex-col gap-1">
        <span className={label}>Desde</span>
        <input
          type="date"
          value={value.from}
          max={today}
          // Borrar la fecha la deja en hoy.
          onChange={(e) => set({ from: e.target.value || today })}
          className={field}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className={label}>Hasta</span>
        <input
          type="date"
          value={value.to}
          max={today}
          onChange={(e) => set({ to: e.target.value || today })}
          className={field}
        />
      </label>
      {isOwner && (
        <label className="flex flex-col gap-1">
          <span className={label}>Vendedora</span>
          <select
            value={value.sellerId}
            onChange={(e) => set({ sellerId: e.target.value })}
            className={field}
          >
            <option value="">Todas</option>
            {sellers.data?.map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="flex flex-col gap-1">
        <span className={label}>Medio de pago</span>
        <select
          value={value.method}
          onChange={(e) => set({ method: e.target.value as PaymentMethod | '' })}
          className={field}
        >
          <option value="">Todos los medios</option>
          {METHODS.map((m) => (
            <option key={m} value={m}>
              {METHOD_LABEL[m]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className={label}>Origen</span>
        <select
          value={value.channel}
          onChange={(e) => set({ channel: e.target.value as SaleChannel | '' })}
          className={field}
        >
          <option value="">Local y Córdoba</option>
          {CHANNEL_OPTIONS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className={label}>Estado</span>
        <select
          value={value.status}
          onChange={(e) => set({ status: e.target.value as SaleStatus | '' })}
          className={field}
        >
          <option value="">Todas</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

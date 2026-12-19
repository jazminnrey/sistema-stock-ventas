import { todayInArgentina } from '@/shared/lib/format'
import { CHANNEL_FILTER, TYPE_FILTER, TYPE_LABEL } from './labels'
import type { FilterState } from './filters'
import { ProductSearch } from './ProductSearch'
import { field, labelText } from './styles'
import type { SaleChannel, StockMovementType } from './types'

interface Props {
  value: FilterState
  onChange: (value: FilterState) => void
}

/** Filtros del historial (contrato S4 §3.2, §8 #7): prenda, origen, tipo y fechas. */
export function MovementFilters({ value, onChange }: Props) {
  const set = (patch: Partial<FilterState>) => onChange({ ...value, ...patch })
  const today = todayInArgentina()

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <ProductSearch
          label="Prenda"
          chosen={value.product}
          onChoose={(product) => set({ product })}
          placeholder="Todas las prendas: buscá por nombre o código"
        />
      </div>
      <label className="flex flex-col gap-1">
        <span className={labelText}>Origen</span>
        <select
          value={value.channel}
          onChange={(e) => set({ channel: e.target.value as SaleChannel | '' })}
          className={field}
        >
          <option value="">Local y Córdoba</option>
          {CHANNEL_FILTER.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className={labelText}>Tipo de movimiento</span>
        <select
          value={value.type}
          onChange={(e) => set({ type: e.target.value as StockMovementType | '' })}
          className={field}
        >
          <option value="">Todos los movimientos</option>
          {TYPE_FILTER.map((t) => (
            <option key={t} value={t}>
              {TYPE_LABEL[t]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className={labelText}>Desde</span>
        <input
          type="date"
          value={value.from}
          max={today}
          onChange={(e) => set({ from: e.target.value })}
          className={field}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className={labelText}>Hasta</span>
        <input
          type="date"
          value={value.to}
          max={today}
          onChange={(e) => set({ to: e.target.value })}
          className={field}
        />
      </label>
    </div>
  )
}

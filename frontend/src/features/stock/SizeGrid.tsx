import type { Size, Variant } from '@/shared/api/catalog'
import { stockMarkClass, stockStatusText } from '@/shared/lib/stock-status'
import { cn } from '@/shared/lib/utils'

/**
 * La tablita de talles de una prenda (docs/prototipo/STOCK_TABLA.md): solo los talles que tiene, en su
 * orden, y al final Total. Si la prenda tiene colores, una fila por color. Poco stock y agotado llevan
 * su marca (HU-06).
 *
 * Total suma lo que se ve en la fila (sin lo dado de baja): si filtrás por talle, es el stock de ese talle
 * (decisión de jazmin en HU-05). Una combinación de talle y color que no existe se ve "—", para no
 * confundirla con un 0.
 */
export function SizeGrid({ variants }: { variants: Variant[] }) {
  if (variants.length === 0) return <p className="text-muted">—</p>

  // Las variantes llegan ordenadas por talle y color (contrato S2 §2).
  const sizes: Size[] = []
  for (const v of variants) if (!sizes.some((s) => s.id === v.size.id)) sizes.push(v.size)
  const withColor = variants.some((v) => v.color !== '')
  const colors = withColor
    ? [...new Set(variants.map((v) => v.color))].sort((a, b) =>
        a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, 'es', { sensitivity: 'base' }),
      )
    : ['']

  const cell = 'border-r border-b border-brand-line px-1 py-1.5 text-center text-brand-ink'
  const head = cn(cell, 'bg-brand-soft/85 text-[13px] font-bold')

  return (
    <div className="overflow-x-auto">
      <table className="border-separate border-spacing-0 overflow-hidden rounded-[9px] border-t border-l border-brand-line bg-white/55">
        <thead>
          <tr>
            {withColor && (
              <th scope="col" className={cn(head, 'min-w-16 pl-2 text-left sm:min-w-20 sm:pl-2.5')}>
                Color
              </th>
            )}
            {sizes.map((s) => (
              <th key={s.id} scope="col" className={cn(head, 'min-w-9 sm:min-w-12')}>
                {s.label}
              </th>
            ))}
            <th scope="col" className={cn(head, 'min-w-11 bg-brand-soft/85 sm:min-w-14')}>
              Total
            </th>
          </tr>
        </thead>
        <tbody>
          {colors.map((color) => {
            const row = variants.filter((v) => v.color === color)
            const total = row.filter((v) => v.active).reduce((sum, v) => sum + v.stock, 0)
            return (
              <tr key={color}>
                {withColor && (
                  <th
                    scope="row"
                    className={cn(cell, 'pl-2 text-left text-[13.5px] font-normal sm:pl-2.5')}
                  >
                    {color || 'Sin color'}
                  </th>
                )}
                {sizes.map((s) => {
                  const v = row.find((x) => x.size.id === s.id)
                  return (
                    <td key={s.id} className={cn(cell, 'font-semibold tabular-nums')}>
                      {!v ? (
                        <span className="font-normal text-muted">—</span>
                      ) : v.active ? (
                        <span
                          className={cn('inline-block min-w-6.5', stockMarkClass(v))}
                          title={stockStatusText(v) ?? undefined}
                        >
                          {v.stock}
                          {stockStatusText(v) && (
                            <span className="sr-only"> ({stockStatusText(v)})</span>
                          )}
                        </span>
                      ) : (
                        <s className="font-normal text-muted" title="Dado de baja">
                          {v.stock}
                          <span className="sr-only"> (dado de baja)</span>
                        </s>
                      )}
                    </td>
                  )
                })}
                <td className={cn(cell, 'bg-brand-soft/50 font-bold tabular-nums')}>{total}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

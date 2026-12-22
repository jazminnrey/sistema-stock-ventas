import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useSession } from '@/features/auth/session-context'
import { useCategories, useSizes, useSuppliers } from '@/shared/api/catalog'
import { apiErrorMessage } from '@/shared/api/client'
import { useDownload } from '@/shared/api/download'
import { money } from '@/shared/lib/format'
import { cn } from '@/shared/lib/utils'
import { stockMarkClass } from '@/shared/lib/stock-status'
import {
  type StockFilters,
  type StockProduct,
  type StockStatusFilter,
  useColors,
  useStock,
} from './api'
import { SizeGrid } from './SizeGrid'

/**
 * /stock: stock por talle con filtros y búsqueda (HU-05, RF-11). Diseño: docs/prototipo/STOCK_TABLA.md.
 * Todas la ven; la empleada no recibe costo ni % (RF-19) y la jefa además puede ver lo dado de baja.
 * Los filtros viven en la URL, así "atrás" o recargar no los pierde.
 */
export function StockPage() {
  const { user } = useSession()
  const isOwner = user?.role === 'OWNER'
  const download = useDownload()
  const [params, setParams] = useSearchParams()
  const filters = readFilters(params, isOwner)

  // El buscador consulta cuando dejás de escribir.
  const [search, setSearch] = useState(filters.q ?? '')
  // Lo último que el buscador mandó a la URL. Si la URL cambia por otro lado ("atrás" del navegador),
  // el buscador pasa a mostrar lo que se está filtrando.
  const [sentQ, setSentQ] = useState(filters.q)
  const [syncedQ, setSyncedQ] = useState(filters.q)
  if (filters.q !== syncedQ) {
    setSyncedQ(filters.q)
    if (filters.q !== sentQ) {
      setSentQ(filters.q)
      setSearch(filters.q ?? '')
    }
  }
  useEffect(() => {
    const timer = setTimeout(() => {
      const q = search.trim()
      setSentQ(q || undefined)
      setParam('q', q)
    }, 300)
    return () => clearTimeout(timer)
    // setParam cambia en cada render; alcanza con mirar el texto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  function setParam(key: string, value: string) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )
  }

  /** El desplegable de color manda `color` o `noColor` (contrato S2 §3.3.1), nunca los dos. */
  function setColor(value: string) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('color')
        next.delete('noColor')
        if (value === NO_COLOR) next.set('noColor', 'true')
        else if (value) next.set('color', value.slice(2))
        return next
      },
      { replace: true },
    )
  }

  /** El desplegable de proveedor manda `supplierId` o `noSupplier` (contrato S4 §3.10.2), nunca los dos. */
  function setSupplier(value: string) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('supplierId')
        next.delete('noSupplier')
        if (value === NO_SUPPLIER) next.set('noSupplier', 'true')
        else if (value) next.set('supplierId', value)
        return next
      },
      { replace: true },
    )
  }

  const stock = useStock(filters)
  const categories = useCategories()
  const suppliers = useSuppliers()
  const sizes = useSizes()
  const colors = useColors()

  const items = stock.data?.pages.flatMap((p) => p.items) ?? []
  const total = stock.data?.pages[0]?.total ?? 0

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Stock</h1>
          {stock.data && (
            <p className="mt-2 text-[14.5px] text-muted">
              {total === 1 ? '1 prenda' : `${total} prendas`}
            </p>
          )}
        </div>
        {isOwner && (
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <div className="flex flex-wrap gap-2.5">
              {/* Exportar (HU-13; contrato S4 §3.6): solo la jefa; baja el Excel de prendas y stock. */}
              <button
                type="button"
                onClick={() => download.mutate({ url: '/exports/products.xlsx' })}
                disabled={download.isPending}
                className="min-h-11 rounded-full border border-brand-line bg-white/70 px-4.5 py-2 font-semibold text-brand-ink hover:bg-white/95 disabled:opacity-60"
              >
                {download.isPending ? 'Exportando…' : 'Exportar prendas y stock'}
              </button>
              <Link
                to="/prendas/nueva"
                className="bg-gold inline-flex min-h-11 items-center rounded-full px-5 font-semibold text-white hover:brightness-105"
              >
                + Cargar prenda nueva
              </Link>
            </div>
            {download.isError && (
              <p
                role="alert"
                className="rounded-xl border border-[rgb(190_90_70/0.35)] bg-[rgb(253_236_232/0.92)] p-3 text-sm font-semibold text-[#8a2f1f]"
              >
                {apiErrorMessage(download.error)}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2.5">
        <label className="flex-[2_1_100%] sm:flex-[2_1_280px]">
          <span className="sr-only">Buscar</span>
          <input
            type="search"
            className={cn(field, 'w-full')}
            placeholder="Buscá por nombre o código"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select
          aria-label="Categoría"
          className={cn(field, filters.categoryId && fieldOn, 'flex-[1_1_40%] sm:flex-[1_1_170px]')}
          value={filters.categoryId ?? ''}
          onChange={(e) => setParam('categoryId', e.target.value)}
        >
          <option value="">Todas las categorías</option>
          {categories.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Talle"
          className={cn(field, filters.sizeId && fieldOn, 'flex-[1_1_40%] sm:flex-[1_1_150px]')}
          value={filters.sizeId ?? ''}
          onChange={(e) => setParam('sizeId', e.target.value)}
        >
          <option value="">Todos los talles</option>
          {sizes.data?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Color"
          className={cn(
            field,
            (filters.noColor || filters.color) && fieldOn,
            'flex-[1_1_40%] sm:flex-[1_1_150px]',
          )}
          value={filters.noColor ? NO_COLOR : filters.color ? `c:${filters.color}` : ''}
          onChange={(e) => setColor(e.target.value)}
        >
          <option value="">Todos los colores</option>
          {colors.data?.map((c) => (
            <option key={c} value={`c:${c}`}>
              {c}
            </option>
          ))}
          <option value={NO_COLOR}>Sin color</option>
        </select>
        {/* Proveedor (HU-29, RF-11): lo ven las dos. */}
        <select
          aria-label="Proveedor"
          className={cn(
            field,
            (filters.noSupplier || filters.supplierId) && fieldOn,
            'flex-[1_1_40%] sm:flex-[1_1_170px]',
          )}
          value={filters.noSupplier ? NO_SUPPLIER : (filters.supplierId ?? '')}
          onChange={(e) => setSupplier(e.target.value)}
        >
          <option value="">Todos los proveedores</option>
          <option value={NO_SUPPLIER}>Sin proveedor</option>
          {suppliers.data?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Estado"
          className={cn(
            field,
            filters.stockStatus && fieldOn,
            'flex-[1_1_40%] sm:flex-[1_1_150px]',
          )}
          value={filters.stockStatus ?? ''}
          onChange={(e) => setParam('stockStatus', e.target.value)}
        >
          <option value="">Todo el stock</option>
          <option value="LOW">Poco stock</option>
          <option value="OUT">Agotado</option>
        </select>
        {isOwner && (
          <label
            className={cn(
              field,
              'flex flex-[1_1_100%] cursor-pointer items-center gap-2.5 sm:flex-none',
              filters.includeInactive && fieldOn,
            )}
          >
            <input
              type="checkbox"
              className="size-5 accent-brand-dark"
              checked={filters.includeInactive ?? false}
              onChange={(e) => setParam('includeInactive', e.target.checked ? 'true' : '')}
            />
            Mostrar dadas de baja
          </label>
        )}
      </div>

      {stock.isPending && <p className="text-muted">Cargando…</p>}
      {stock.isError && (
        <p
          role="alert"
          className="rounded-xl border border-[rgb(190_90_70/0.35)] bg-[rgb(253_236_232/0.92)] p-3 text-sm font-semibold text-[#8a2f1f]"
        >
          {apiErrorMessage(stock.error)}
        </p>
      )}

      {stock.data &&
        (items.length === 0 ? (
          <p className="surface rounded-2xl p-6 text-center text-muted">
            No hay productos con esos filtros.
          </p>
        ) : (
          <div className={cn('transition-opacity', stock.isPlaceholderData && 'opacity-60')}>
            {/* Computadora: tabla de vidrio con una fila separada por prenda. */}
            <table className="-mt-2 hidden w-full border-separate border-spacing-y-2 md:table">
              <thead>
                <tr className="text-left text-sm font-bold text-brand-ink">
                  <th scope="col" className="w-[28%] px-5 pt-1.5">
                    Prenda
                  </th>
                  <th scope="col" className="px-5 pt-1.5">
                    Stock por talle
                  </th>
                  <th scope="col" className="w-[15%] px-5 pt-1.5 text-right">
                    Precio
                  </th>
                  {isOwner && (
                    <th scope="col" className="w-[9%] px-5 pt-1.5">
                      <span className="sr-only">Acciones</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr
                    key={p.id}
                    className={cn(
                      'group align-top shadow-[0_6px_16px_-12px_rgb(71_44_25/0.45)] transition-[translate,box-shadow] duration-200 hover:-translate-y-px hover:shadow-[0_12px_22px_-14px_rgb(71_44_25/0.5)] motion-reduce:transition-none',
                      !p.active && 'text-muted',
                    )}
                  >
                    <th
                      scope="row"
                      className={cn(rowCell, 'rounded-l-[14px] border-l text-left font-normal')}
                    >
                      <ProductName product={p} />
                    </th>
                    <td className={rowCell}>
                      <SizeGrid variants={p.variants} />
                    </td>
                    <td
                      className={cn(rowCell, 'text-right', !isOwner && 'rounded-r-[14px] border-r')}
                    >
                      <Price product={p} />
                    </td>
                    {isOwner && (
                      <td className={cn(rowCell, 'rounded-r-[14px] border-r text-right')}>
                        <EditLink id={p.id} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Celular: filas compactas. */}
            <ul className="flex flex-col gap-2 md:hidden">
              {items.map((p) => (
                <li
                  key={p.id}
                  className={cn(
                    'surface flex flex-col gap-2.5 rounded-2xl bg-[rgb(255_250_245/0.9)] px-3.5 py-3.5',
                    !p.active && 'text-muted',
                  )}
                >
                  <div className="flex justify-between gap-3">
                    <ProductName product={p} />
                    <div className="shrink-0 text-right">
                      <Price product={p} compact />
                    </div>
                  </div>
                  <SizeGrid variants={p.variants} />
                  {isOwner && (
                    <div className="text-right">
                      <EditLink id={p.id} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}

      {stock.data && items.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
          <StockLegend threshold={stock.data.pages[0].lowStockThreshold} />
          <span>
            Mostrando 1 a {items.length} de {total}
          </span>
          {stock.hasNextPage && (
            <button
              type="button"
              className="min-h-11 rounded-full border border-brand-line bg-white/70 px-4.5 py-2 font-semibold text-brand-ink hover:bg-white/95 disabled:opacity-60"
              disabled={stock.isFetchingNextPage}
              onClick={() => void stock.fetchNextPage()}
            >
              {stock.isFetchingNextPage ? 'Cargando…' : 'Ver más'}
            </button>
          )}
        </div>
      )}
    </section>
  )
}

const STOCK_STATUS: StockStatusFilter[] = ['LOW', 'OUT']

/** Leyenda de las marcas (STOCK_TABLA.md), con el mínimo que configuró la jefa. Con 0 no hay poco stock. */
function StockLegend({ threshold }: { threshold: number }) {
  return (
    <div className="flex flex-wrap items-center gap-4 text-brand-ink">
      {threshold > 0 && (
        <span className="inline-flex items-center gap-2">
          <span className={cn('inline-block min-w-6.5 text-center', stockMarkClass(LOW))}>
            {threshold}
          </span>
          {threshold === 1 ? 'Queda 1' : `Quedan ${threshold} o menos`}
        </span>
      )}
      <span className="inline-flex items-center gap-2">
        <span
          className={cn('inline-block min-w-6.5 text-center font-semibold', stockMarkClass(OUT))}
        >
          0
        </span>
        Agotado
      </span>
    </div>
  )
}

const LOW = { active: true, status: 'LOW' } as const
const OUT = { active: true, status: 'OUT' } as const

/** Valor de "Sin color" en el desplegable; los colores van como `c:<color>`, así no se confunden. */
const NO_COLOR = 'none'

/** Valor de "Sin proveedor" en el desplegable; los proveedores van por id (números). */
const NO_SUPPLIER = 'none'

/** Filtros en cápsulas de vidrio; el que está en uso se marca en ámbar. */
const field =
  'min-h-11 rounded-full border border-white/90 bg-[rgb(255_250_245/0.75)] px-4 text-base text-brand-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.8),0_4px_12px_-8px_rgb(71_44_25/0.35)] outline-none placeholder:text-[#7d6656] hover:bg-[rgb(255_252_249/0.92)] focus:border-brand'
const fieldOn = 'border-brand/70 bg-[rgb(240_226_209/0.92)] font-semibold'

/** Celda de una fila de la tabla: vidrio más opaco para que los números se lean siempre nítidos. */
const rowCell =
  'border-y border-t-white/90 border-b-brand-line/35 border-x-white/90 bg-[rgb(255_250_245/0.82)] px-5 py-3.5 transition-colors group-hover:bg-[rgb(255_253_250/0.95)]'

/** Lee los filtros de la URL; lo que no es válido se ignora. */
function readFilters(params: URLSearchParams, isOwner: boolean): StockFilters {
  const id = (key: string) => {
    const value = params.get(key)
    return value && /^\d+$/.test(value) ? Number(value) : undefined
  }
  return {
    q: params.get('q')?.trim() || undefined,
    categoryId: id('categoryId'),
    sizeId: id('sizeId'),
    color: params.get('color')?.trim() || undefined,
    noColor: params.get('noColor') === 'true' ? true : undefined,
    supplierId: id('supplierId'),
    noSupplier: params.get('noSupplier') === 'true' ? true : undefined,
    stockStatus: STOCK_STATUS.find((s) => s === params.get('stockStatus')),
    includeInactive: isOwner && params.get('includeInactive') === 'true' ? true : undefined,
  }
}

function ProductName({ product }: { product: StockProduct }) {
  return (
    <div>
      <div className="font-bold text-brand-ink">{product.name}</div>
      <div className="mt-0.5 text-sm text-muted">
        {product.code} · {product.category.name}
        {/* El proveedor se muestra en la fila (HU-29, decisión de jazmin). */}
        {product.supplier && <> · {product.supplier.name}</>}
      </div>
      {!product.active && (
        <span className="mt-1.5 inline-block rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand-ink">
          Dada de baja
        </span>
      )}
    </div>
  )
}

/** Precio como la maqueta: el que se cobra en efectivo (o la promo) y, debajo, el de tarjeta. */
function Price({ product, compact }: { product: StockProduct; compact?: boolean }) {
  const promo = product.promoPrice
  return (
    <>
      <div className="whitespace-nowrap text-brand-ink">
        {promo !== null && (
          <span className="mr-1.5 rounded-full border border-brand-line bg-brand-soft px-2 py-0.5 text-xs font-bold text-[#6e4424]">
            Promo
          </span>
        )}
        <b>{money(promo ?? product.cashPrice)}</b>
      </div>
      <div className="mt-0.5 text-sm whitespace-nowrap text-muted">
        {promo !== null && !compact && (
          <>
            <s>{money(product.cashPrice)}</s> ·{' '}
          </>
        )}
        {/* "Solo contado" no tiene precio tarjeta (HU-29, decisión de jazmin). */}
        {product.cardPrice === null ? 'Solo contado' : <>Tarjeta {money(product.cardPrice)}</>}
      </div>
    </>
  )
}

function EditLink({ id }: { id: number }) {
  return (
    <Link
      to={`/prendas/${id}`}
      className="inline-flex min-h-9 items-center rounded-full bg-brand-dark px-4 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgb(255_225_190/0.35),0_6px_14px_-8px_rgb(110_64_30/0.8)] hover:bg-[#7d4e2b]"
    >
      Editar
    </Link>
  )
}

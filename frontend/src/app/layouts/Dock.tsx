import { useReservationsEnabled } from '@/features/reservations/api'
import { useCash } from '@/features/cash/api'
import {
  BookOpen,
  Wallet,
  ArrowLeftRight,
  ChartColumn,
  Ellipsis,
  History,
  House,
  PackageOpen,
  ReceiptText,
  Settings,
  Shirt,
  Shuffle,
  Tag,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { Fragment, useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import type { Role } from '@/shared/api/client'
import { cn } from '@/shared/lib/utils'

interface Item {
  to: string
  label: string
  icon: LucideIcon
  roles: Role[]
  /** Grupo del Dock de la compu: entre grupos va una rayita. */
  group: number
  /** Nueva venta: es lo que más se usa, va con el ícono ámbar. */
  sale?: boolean
}

/** Menú según el rol (tabla 4.9 del plan). */
const MENU: Item[] = [
  { to: '/', label: 'Inicio', icon: House, roles: ['OWNER', 'EMPLOYEE'], group: 0 },
  {
    to: '/ventas/nueva',
    label: 'Nueva venta',
    icon: Tag,
    roles: ['OWNER', 'EMPLOYEE'],
    group: 0,
    sale: true,
  },
  // Caja al lado de Nueva venta: es igual de importante (pedido de jazmin, 23/12/2026).
  { to: '/caja', label: 'Caja del día', icon: Wallet, roles: ['OWNER', 'EMPLOYEE'], group: 0 },
  { to: '/stock', label: 'Stock', icon: Shirt, roles: ['OWNER', 'EMPLOYEE'], group: 1 },
  {
    to: '/mercaderia',
    label: 'Cargar mercadería',
    icon: PackageOpen,
    roles: ['OWNER'],
    group: 1,
  },
  { to: '/historial', label: 'Historial', icon: History, roles: ['OWNER', 'EMPLOYEE'], group: 1 },
  { to: '/ventas', label: 'Ventas', icon: ReceiptText, roles: ['OWNER', 'EMPLOYEE'], group: 1 },
  {
    to: '/cambios',
    label: 'Cambios',
    icon: ArrowLeftRight,
    roles: ['OWNER', 'EMPLOYEE'],
    group: 1,
  },
  {
    to: '/senas',
    label: 'Cuentas y señas',
    icon: BookOpen,
    roles: ['OWNER', 'EMPLOYEE'],
    group: 1,
  },
  {
    to: '/a-prueba',
    label: 'A prueba',
    icon: Shuffle,
    roles: ['OWNER', 'EMPLOYEE'],
    group: 1,
  },
  { to: '/ventas-por-mes', label: 'Ventas por mes', icon: ChartColumn, roles: ['OWNER'], group: 2 },
  { to: '/usuarios', label: 'Usuarios', icon: Users, roles: ['OWNER'], group: 2 },
  { to: '/configuracion', label: 'Configuración', icon: Settings, roles: ['OWNER'], group: 2 },
]

/** Barra del celular: Vender al medio con Caja al lado, y lo demás en "Más" (HU-26, HU-23). */
const MOBILE = ['/', '/stock', '/ventas/nueva', '/caja', '/ventas']
const MOBILE_LABEL: Record<string, string> = { '/ventas/nueva': 'Vender', '/caja': 'Caja' }

// Lupa, como el Dock de la Mac: cada ícono crece según lo cerca que pasa el mouse, con un resorte suave.
const BASE = 50
const MAX = 1.5
const RANGE = 170

/** El apartado abierto: Ventas también queda marcado en el detalle de una venta, Stock en una prenda. */
function isCurrent(to: string, pathname: string) {
  if (to === '/') return pathname === '/'
  if (to === '/ventas') return pathname === '/ventas' || /^\/ventas\/\d+$/.test(pathname)
  if (to === '/stock') return pathname === '/stock' || pathname.startsWith('/prendas')
  if (to === '/cambios') return pathname.startsWith('/cambios')
  if (to === '/caja') return pathname.startsWith('/caja')
  return pathname === to
}

/**
 * Menú tipo Dock (aprobado con el Inicio). En la compu, vidrio con lupa al pasar el mouse y el nombre arriba;
 * el apartado abierto en ámbar mate. En el celular, una barra fija abajo con Vender al medio.
 */
export function Dock({ role }: { role: Role }) {
  const rowRef = useRef<HTMLUListElement>(null)
  const { pathname } = useLocation()
  const [more, setMore] = useState(false)
  const cash = useCash()
  const reservations = useReservationsEnabled()
  const items = MENU.filter(
    (item) =>
      item.roles.includes(role) &&
      (item.to !== '/caja' || cash.data?.enabled) &&
      ((item.to !== '/senas' && item.to !== '/a-prueba') || reservations.data?.enabled),
  )
  // Caja, Cuentas y A prueba aparecen después, al saber que están habilitadas: la lupa las tiene que sumar.
  const shown = items.map((item) => item.to).join()
  // Solo los que esta usuaria puede ver (Caja aparece cuando está habilitada).
  const mobile = MOBILE.flatMap((to) => items.filter((m) => m.to === to))
  const extra = items.filter((m) => !MOBILE.includes(m.to))
  const extraOpen = extra.some((m) => isCurrent(m.to, pathname))

  // Al cambiar de pantalla se cierra "Más".
  const [lastPath, setLastPath] = useState(pathname)
  if (pathname !== lastPath) {
    setLastPath(pathname)
    setMore(false)
  }

  useEffect(() => {
    const row = rowRef.current
    const canHover = matchMedia('(hover: hover) and (min-width: 768px)').matches
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!row || !canHover) return
    const tiles = [...row.querySelectorAll<HTMLElement>('[data-tile]')]
    const cur = tiles.map(() => 1)
    const vel = tiles.map(() => 0)
    const tgt = tiles.map(() => 1)
    let raf = 0
    const aim = (x: number | null) => {
      tiles.forEach((tile, i) => {
        const r = tile.getBoundingClientRect()
        const d = x === null ? Infinity : Math.abs(x - (r.left + r.width / 2))
        tgt[i] = d > RANGE ? 1 : 1 + (MAX - 1) * Math.cos((d / RANGE) * (Math.PI / 2)) ** 2
      })
    }
    const frame = () => {
      raf = 0
      let moving = false
      tiles.forEach((tile, i) => {
        if (still) cur[i] = tgt[i]
        else {
          vel[i] = (vel[i] + (tgt[i] - cur[i]) * 0.22) * 0.62
          cur[i] += vel[i]
        }
        if (Math.abs(vel[i]) > 1e-4 || Math.abs(tgt[i] - cur[i]) > 1e-3) moving = true
        tile.style.setProperty('--s', `${(BASE * cur[i]).toFixed(2)}px`)
        tile.style.setProperty('--lift', `${(-(cur[i] - 1) * 22).toFixed(2)}px`)
        tile.closest('li')?.toggleAttribute('data-near', cur[i] > MAX - 0.08)
      })
      if (moving) raf = requestAnimationFrame(frame)
    }
    const go = () => {
      if (!raf) raf = requestAnimationFrame(frame)
    }
    const onMove = (e: PointerEvent) => {
      aim(e.clientX)
      go()
    }
    const onLeave = () => {
      aim(null)
      go()
    }
    const onFocus = (e: FocusEvent) => {
      const tile = (e.target as HTMLElement).querySelector<HTMLElement>('[data-tile]')
      if (!tile) return
      const r = tile.getBoundingClientRect()
      aim(r.left + r.width / 2)
      go()
    }
    row.addEventListener('pointermove', onMove)
    row.addEventListener('pointerleave', onLeave)
    row.addEventListener('focusin', onFocus)
    row.addEventListener('focusout', onLeave)
    return () => {
      cancelAnimationFrame(raf)
      row.removeEventListener('pointermove', onMove)
      row.removeEventListener('pointerleave', onLeave)
      row.removeEventListener('focusin', onFocus)
      row.removeEventListener('focusout', onLeave)
    }
  }, [shown])

  return (
    <nav aria-label="Menú">
      {/* Compu */}
      <ul
        ref={rowRef}
        className="fixed bottom-[18px] left-1/2 z-20 hidden -translate-x-1/2 items-end gap-3.5 rounded-[22px] border border-white/65 bg-[rgb(255_246_235/0.5)] px-5 py-[9px] shadow-[inset_0_1px_0_rgb(255_255_255/0.7),0_12px_30px_rgb(90_59_34/0.18)] backdrop-blur-[24px] backdrop-saturate-[1.6] md:flex"
      >
        {items.map((item, i) => (
          <Fragment key={item.to}>
            {i > 0 && items[i - 1].group !== item.group && (
              <li
                aria-hidden="true"
                className="mx-0.5 h-9 w-px self-center bg-linear-to-b from-transparent via-brand-ink/30 to-transparent"
              />
            )}
            <li className="group relative">
              <DockLink item={item} current={isCurrent(item.to, pathname)} />
            </li>
          </Fragment>
        ))}
      </ul>

      {/* Celular */}
      {more && (
        <div className="fixed inset-x-3 bottom-[92px] z-30 grid gap-1 rounded-2xl border border-white/90 bg-[rgb(255_250_245/0.95)] p-3.5 shadow-[0_12px_30px_rgb(71_44_25/0.2)] backdrop-blur-xl md:hidden">
          {role === 'OWNER' && <p className="mb-1 text-xs text-muted">Administración</p>}
          {extra.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              aria-current={isCurrent(to, pathname) ? 'page' : undefined}
              className="flex min-h-11 items-center gap-3 rounded-xl px-2.5 text-brand-ink hover:bg-white/70 aria-[current=page]:font-semibold aria-[current=page]:text-brand-dark"
            >
              <Icon aria-hidden="true" strokeWidth={1.5} className="size-5.5" />
              {label}
            </NavLink>
          ))}
        </div>
      )}
      <ul className="fixed inset-x-0 bottom-0 z-20 flex items-end justify-around border-t border-white/85 bg-[rgb(255_248_240/0.82)] px-1.5 pt-2 pb-[max(14px,env(safe-area-inset-bottom))] shadow-[0_-12px_30px_-20px_rgb(60_45_32/0.45)] backdrop-blur-[22px] backdrop-saturate-150 md:hidden">
        {mobile.map((item) => (
          <li key={item.to}>
            <MobileLink item={item} current={isCurrent(item.to, pathname)} />
          </li>
        ))}
        {extra.length > 0 && (
          <li>
            <button
              type="button"
              aria-expanded={more}
              onClick={() => setMore(!more)}
              className={cn(
                'flex min-w-15 flex-col items-center gap-0.5 text-[11px] text-muted',
                (more || extraOpen) && 'font-semibold text-brand-ink',
              )}
            >
              <span
                className={cn(
                  'grid h-8 w-10 place-items-center rounded-[10px]',
                  extraOpen && 'bg-brand text-white',
                )}
              >
                <Ellipsis aria-hidden="true" strokeWidth={1.6} className="size-5.5" />
              </span>
              Más
            </button>
          </li>
        )}
      </ul>
    </nav>
  )
}

function DockLink({ item, current }: { item: Item; current: boolean }) {
  const { to, label, icon: Icon, sale } = item
  return (
    <NavLink
      to={to}
      end
      aria-label={label}
      aria-current={current ? 'page' : undefined}
      className="relative flex flex-col items-center"
    >
      <span
        data-tile
        className={cn(
          'grid size-[var(--s,50px)] translate-y-[var(--lift,0px)] place-items-center rounded-[13px] transition-colors',
          current
            ? 'bg-brand text-white shadow-[inset_0_1px_0_rgb(255_225_190/0.35),0_8px_16px_-8px_rgb(110_64_30/0.7)]'
            : cn(
                'group-hover:bg-white/70 group-data-near:bg-white/70',
                sale ? 'text-brand-dark' : 'text-brand-ink',
              ),
        )}
      >
        <Icon
          aria-hidden="true"
          strokeWidth={sale && !current ? 1.9 : 1.5}
          className="size-[calc(var(--s,50px)*0.44)]"
        />
      </span>
      {/* Nombre: globito de vidrio arriba al pasar el mouse (o con el foco del teclado). */}
      <span className="pointer-events-none absolute bottom-[calc(100%+14px-var(--lift,0px))] left-1/2 -translate-x-1/2 translate-y-1.5 scale-95 rounded-[10px] border border-white/85 bg-[rgb(255_252_247/0.85)] px-3 py-[5px] text-[13px] font-medium whitespace-nowrap text-brand-ink opacity-0 shadow-[0_10px_20px_-10px_rgb(60_45_32/0.45)] backdrop-blur-md transition group-hover:translate-y-0 group-hover:scale-100 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:scale-100 group-focus-within:opacity-100 group-data-near:translate-y-0 group-data-near:scale-100 group-data-near:opacity-100">
        {label}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'absolute -bottom-[7px] size-[5px] rounded-full bg-brand',
          !current && 'hidden',
        )}
      />
    </NavLink>
  )
}

function MobileLink({ item, current }: { item: Item; current: boolean }) {
  const { to, icon: Icon, sale } = item
  const label = MOBILE_LABEL[to] ?? item.label
  return (
    <NavLink
      to={to}
      end
      aria-current={current ? 'page' : undefined}
      className={cn(
        'flex min-w-15 flex-col items-center gap-0.5 text-[11px] text-muted',
        (current || sale) && 'font-semibold text-brand-ink',
      )}
    >
      <span
        className={cn(
          'grid place-items-center',
          sale
            ? '-mt-[26px] size-14 rounded-full bg-gold text-white shadow-[0_0_0_4px_rgb(255_246_235/0.9),0_10px_22px_-8px_rgb(120_72_34/0.75)]'
            : cn('h-8 w-10 rounded-[10px]', current && 'bg-brand text-white'),
        )}
      >
        <Icon aria-hidden="true" strokeWidth={1.6} className={sale ? 'size-6' : 'size-5.5'} />
      </span>
      {label}
    </NavLink>
  )
}

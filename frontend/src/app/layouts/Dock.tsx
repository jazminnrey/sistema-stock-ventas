import {
  ChartColumn,
  House,
  PackageOpen,
  ReceiptText,
  Settings,
  Shirt,
  Tag,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef } from 'react'
import { NavLink, useLocation } from 'react-router'
import type { Role } from '@/shared/api/client'
import { cn } from '@/shared/lib/utils'

/** Menú según el rol (tabla 4.9 del plan). "Nueva venta" va en dorado: es lo que más se usa. */
const MENU: { to: string; label: string; icon: LucideIcon; roles: Role[]; gold?: boolean }[] = [
  { to: '/', label: 'Inicio', icon: House, roles: ['OWNER', 'EMPLOYEE'] },
  {
    to: '/ventas/nueva',
    label: 'Nueva venta',
    icon: Tag,
    roles: ['OWNER', 'EMPLOYEE'],
    gold: true,
  },
  { to: '/stock', label: 'Stock', icon: Shirt, roles: ['OWNER', 'EMPLOYEE'] },
  { to: '/mercaderia', label: 'Mercadería', icon: PackageOpen, roles: ['OWNER', 'EMPLOYEE'] },
  { to: '/ventas', label: 'Ventas', icon: ReceiptText, roles: ['OWNER', 'EMPLOYEE'] },
  { to: '/ventas-por-mes', label: 'Ventas por mes', icon: ChartColumn, roles: ['OWNER'] },
  { to: '/usuarios', label: 'Usuarios', icon: Users, roles: ['OWNER'] },
  { to: '/configuracion', label: 'Configuración', icon: Settings, roles: ['OWNER'] },
]

// Lupa, como el Dock de la Mac: cada ícono crece según lo cerca que pasa el mouse.
const BASE = 52
const MAX = 84
const RANGE = 140

/**
 * Menú tipo dock, fijo abajo. En la PC los íconos se agrandan al pasar el mouse y muestran el nombre. En el
 * celular es una barra que se desliza, con el nombre debajo de cada ícono (con el dedo no hay mouse).
 */
export function Dock({ role }: { role: Role }) {
  const dockRef = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  const items = MENU.filter((item) => item.roles.includes(role))

  useEffect(() => {
    const dock = dockRef.current
    if (!dock) return
    // En el celular, la pestaña de la pantalla abierta se trae a la vista (como el menú anterior, HU-15).
    dock
      .querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [pathname])

  useEffect(() => {
    const dock = dockRef.current
    const canHover = matchMedia('(hover: hover) and (min-width: 768px)').matches
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!dock || !canHover || still) return
    const tiles = [...dock.querySelectorAll<HTMLElement>('[data-tile]')]
    const onMove = (e: MouseEvent) => {
      for (const tile of tiles) {
        const r = tile.getBoundingClientRect()
        const k = Math.max(0, 1 - Math.abs(e.clientX - (r.left + r.width / 2)) / RANGE)
        const size = BASE + (MAX - BASE) * Math.sin((k * Math.PI) / 2) ** 2
        tile.style.setProperty('--s', `${size}px`)
      }
    }
    const onLeave = () => tiles.forEach((tile) => tile.style.removeProperty('--s'))
    dock.addEventListener('mousemove', onMove)
    dock.addEventListener('mouseleave', onLeave)
    return () => {
      dock.removeEventListener('mousemove', onMove)
      dock.removeEventListener('mouseleave', onLeave)
    }
  }, [role])

  return (
    <nav
      ref={dockRef}
      aria-label="Menú"
      className="fixed inset-x-2 bottom-2 z-20 flex items-end gap-1 overflow-x-auto rounded-3xl border border-nav-line bg-header/80 px-2 pt-2 pb-1 shadow-lg backdrop-blur-xl md:inset-x-auto md:left-1/2 md:h-[72px] md:-translate-x-1/2 md:gap-2 md:overflow-visible md:px-3 md:pb-2"
    >
      {items.map(({ to, label, icon: Icon, gold }) => (
        <NavLink
          key={to}
          to={to}
          end
          className="group relative flex shrink-0 flex-col items-center gap-1 md:block"
        >
          {({ isActive }) => (
            <>
              <span
                data-tile
                className={cn(
                  'grid size-12 place-items-center rounded-2xl border shadow-sm transition-[width,height] duration-100 ease-out md:size-[var(--s,52px)] md:rounded-[calc(var(--s,52px)*0.26)]',
                  gold
                    ? 'bg-gold border-brand text-brand-ink'
                    : 'border-nav-line bg-linear-to-b from-white to-nav text-brand-ink',
                )}
              >
                <Icon aria-hidden="true" strokeWidth={1.6} className="size-[46%]" />
              </span>
              {/* Nombre: debajo en el celular, globito arriba al pasar el mouse en la PC. */}
              <span
                className={cn(
                  'text-[11px] leading-none whitespace-nowrap text-brand-ink md:pointer-events-none md:absolute md:bottom-full md:left-1/2 md:mb-3 md:-translate-x-1/2 md:translate-y-1 md:rounded-lg md:bg-brand-ink md:px-2.5 md:py-1.5 md:text-xs md:text-header md:opacity-0 md:transition md:group-hover:translate-y-0 md:group-hover:opacity-100 md:group-focus-visible:translate-y-0 md:group-focus-visible:opacity-100',
                  isActive && 'font-semibold',
                )}
              >
                {label}
              </span>
              {/* Puntito de la pantalla abierta, como las apps abiertas en la Mac. */}
              <span
                aria-hidden="true"
                className={cn(
                  'hidden size-1 rounded-full bg-brand-ink md:absolute md:-bottom-1.5 md:left-1/2 md:block md:-translate-x-1/2',
                  !isActive && 'md:hidden',
                )}
              />
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

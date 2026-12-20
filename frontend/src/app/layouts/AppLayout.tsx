import { useEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { useSession } from '@/features/auth/session-context'
import type { Role } from '@/shared/api/client'
import logoName from '@/shared/assets/logo-nombre.webp'
import { cn } from '@/shared/lib/utils'

/** Menú según el rol (tabla 4.9 del plan). Las secciones se suman sprint a sprint. */
const MENU: { to: string; label: string; roles: Role[] }[] = [
  { to: '/', label: 'Inicio', roles: ['OWNER', 'EMPLOYEE'] },
  { to: '/stock', label: 'Stock', roles: ['OWNER', 'EMPLOYEE'] },
  { to: '/mercaderia', label: 'Mercadería', roles: ['OWNER', 'EMPLOYEE'] },
  { to: '/ventas/nueva', label: 'Nueva venta', roles: ['OWNER', 'EMPLOYEE'] },
  { to: '/ventas', label: 'Ventas', roles: ['OWNER', 'EMPLOYEE'] },
  { to: '/ventas-por-mes', label: 'Ventas por mes', roles: ['OWNER'] },
  { to: '/usuarios', label: 'Usuarios', roles: ['OWNER'] },
  { to: '/configuracion', label: 'Configuración', roles: ['OWNER'] },
]

const ROLE_LABEL: Record<Role, string> = { OWNER: 'Jefa', EMPLOYEE: 'Empleada' }

export function AppLayout() {
  const { user, logout } = useSession()
  // La tabla de stock, el historial y las ventas necesitan más ancho que los formularios.
  const { pathname } = useLocation()
  const wide = pathname === '/stock' || pathname === '/mercaderia' || pathname.startsWith('/ventas')
  // Al cambiar de pantalla (HU-15):
  // - se abre desde arriba, no a la altura en que estaba la anterior. Solo con la ruta: los filtros de
  //   Stock y Ventas cambian la URL y no tienen que mover la pantalla;
  // - en el celular el menú es una barra que se desliza (§9 J5): la pestaña de la pantalla abierta se
  //   trae a la vista, para que se vea dónde estás aunque sea una de las del final.
  const navRef = useRef<HTMLElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    navRef.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [pathname, user])
  if (!user) return null
  const items = MENU.filter((item) => item.roles.includes(user.role))

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 shadow-sm">
        <div className="bg-paper flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <img src={logoName} alt="Chicas Bonitas" className="h-9 w-auto shrink-0" />
          <div className="flex min-w-0 items-center gap-5">
            <div className="min-w-0 text-right">
              <p className="truncate font-semibold text-brand-ink">{user.name}</p>
              <p className="mt-0.5 text-xs text-muted">{ROLE_LABEL[user.role]}</p>
            </div>
            <button
              onClick={() => void logout()}
              className="rounded-lg border border-brand px-3 py-1.5 text-sm font-medium text-brand-ink hover:bg-white/60"
            >
              Salir
            </button>
          </div>
        </div>
        <nav
          ref={navRef}
          className="flex gap-1 overflow-x-auto border-y border-nav-line bg-nav px-2 py-2 sm:px-4"
        >
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end
              className={({ isActive }) =>
                cn(
                  'rounded-full px-4 py-2 text-sm whitespace-nowrap',
                  isActive
                    ? 'bg-gold font-semibold text-brand-ink shadow-sm'
                    : 'text-brand-ink hover:bg-white/50',
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className={cn('mx-auto p-4', wide ? 'max-w-6xl sm:px-6 sm:py-8' : 'max-w-3xl')}>
        <Outlet />
      </main>
    </div>
  )
}

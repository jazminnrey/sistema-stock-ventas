import { LogOut, UserRound } from 'lucide-react'
import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router'
import { useSession } from '@/features/auth/session-context'
import type { Role } from '@/shared/api/client'
import { cn } from '@/shared/lib/utils'
import { Backdrop } from './Backdrop'
import { Dock } from './Dock'
import { BackButton } from '@/shared/components/BackButton'

const ROLE_LABEL: Record<Role, string> = { OWNER: 'Jefa', EMPLOYEE: 'Empleada' }

/** Pantallas angostas: el panel de vidrio se ajusta al formulario en vez de ocupar todo el ancho. */
const NARROW = ['/configuracion', '/mercaderia', '/prendas/nueva', '/usuarios']

/**
 * Marco de todas las pantallas (Glass & Motion, dirección 10): el local desenfocado de fondo, la barra de
 * arriba en vidrio, cada apartado dentro de un panel de vidrio y el Dock abajo. El inicio va sin panel: tiene
 * su propio diseño a pantalla completa.
 */
export function AppLayout() {
  const { user, logout } = useSession()
  const { pathname } = useLocation()
  const home = pathname === '/'
  const narrow = NARROW.includes(pathname)
  const detail = /^\/ventas\/\d+$/.test(pathname)
  // Al cambiar de pantalla se abre desde arriba, no a la altura en que estaba la anterior (HU-15). Solo con
  // la ruta: los filtros de Stock y Ventas cambian la URL y no tienen que mover la pantalla.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  if (!user) return null

  return (
    <div className="relative isolate min-h-dvh">
      <Backdrop sharp={home} />
      <header className="sticky top-0 z-10 border-b border-white/60 bg-[rgb(255_248_240/0.55)] backdrop-blur-[16px]">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-7">
          <p className="flex items-center gap-3.5">
            <b className="font-serif text-[17px] font-bold tracking-tight text-brand-ink">
              Chicas Bonitas
            </b>
            <span aria-hidden="true" className="hidden h-[18px] w-px bg-brand-ink/30 sm:block" />
            <span className="hidden text-[11px] tracking-[0.14em] text-muted uppercase sm:block">
              Inventario y ventas
            </span>
          </p>
          <div className="flex min-w-0 items-center gap-2 sm:gap-4">
            <p className="flex min-w-0 items-center gap-2 text-sm">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#5a3820] text-white">
                <UserRound aria-hidden="true" strokeWidth={1.8} className="size-4" />
              </span>
              <span className="truncate font-semibold text-brand-ink">{user.name}</span>
              <span className="hidden text-muted sm:inline">{ROLE_LABEL[user.role]}</span>
            </p>
            <button
              onClick={() => void logout()}
              className="flex min-h-10 items-center gap-1.5 rounded-full border border-brand-line bg-white/60 px-3 text-sm font-medium text-brand-ink hover:bg-white/90"
            >
              <LogOut aria-hidden="true" strokeWidth={1.7} className="size-4" />
              Salir
            </button>
          </div>
        </div>
      </header>
      {/* Abajo queda lugar para el dock, que va fijo encima. */}
      <main className={cn('pb-32', !home && 'px-2.5 pt-3.5 sm:px-8 sm:pt-7')}>
        {home ? (
          <Outlet />
        ) : (
          <div
            className={cn(
              'glass enter mx-auto rounded-[20px] max-sm:bg-[rgb(255_248_240/0.8)] px-3 py-4.5 sm:rounded-[22px] sm:px-7 sm:py-6.5',
              narrow ? 'max-w-3xl' : detail ? 'max-w-4xl' : 'max-w-[1260px]',
            )}
          >
            <BackButton />
            <Outlet />
          </div>
        )}
      </main>
      <Dock role={user.role} />
    </div>
  )
}

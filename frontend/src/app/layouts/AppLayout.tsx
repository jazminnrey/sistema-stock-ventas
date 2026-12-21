import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router'
import { useSession } from '@/features/auth/session-context'
import type { Role } from '@/shared/api/client'
import logoName from '@/shared/assets/logo-nombre.webp'
import { cn } from '@/shared/lib/utils'
import { Dock } from './Dock'

const ROLE_LABEL: Record<Role, string> = { OWNER: 'Jefa', EMPLOYEE: 'Empleada' }

export function AppLayout() {
  const { user, logout } = useSession()
  // La tabla de stock, el historial y las ventas necesitan más ancho que los formularios.
  const { pathname } = useLocation()
  const wide = pathname === '/stock' || pathname === '/mercaderia' || pathname.startsWith('/ventas')
  // El inicio va a pantalla completa, sin márgenes.
  const full = pathname === '/'
  // Al cambiar de pantalla se abre desde arriba, no a la altura en que estaba la anterior (HU-15). Solo con
  // la ruta: los filtros de Stock y Ventas cambian la URL y no tienen que mover la pantalla.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  if (!user) return null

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
      </header>
      {/* Abajo queda lugar para el dock, que va fijo encima. */}
      <main
        className={cn(
          !full && 'mx-auto p-4',
          !full && (wide ? 'max-w-6xl sm:px-6 sm:py-8' : 'max-w-3xl'),
          'pb-32 sm:pb-32',
        )}
      >
        <Outlet />
      </main>
      <Dock role={user.role} />
    </div>
  )
}

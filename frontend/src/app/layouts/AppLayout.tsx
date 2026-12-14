import { NavLink, Outlet } from 'react-router'
import { useSession } from '@/features/auth/session-context'
import type { Role } from '@/shared/api/client'
import { cn } from '@/shared/lib/utils'

/** Menú según el rol (tabla 4.9 del plan). Las secciones se suman sprint a sprint. */
const MENU: { to: string; label: string; roles: Role[] }[] = [
  { to: '/', label: 'Inicio', roles: ['OWNER', 'EMPLOYEE'] },
  { to: '/prendas', label: 'Prendas', roles: ['OWNER'] },
  { to: '/usuarios', label: 'Usuarios', roles: ['OWNER'] },
  { to: '/configuracion', label: 'Configuración', roles: ['OWNER'] },
]

const ROLE_LABEL: Record<Role, string> = { OWNER: 'Jefa', EMPLOYEE: 'Empleada' }

export function AppLayout() {
  const { user, logout } = useSession()
  if (!user) return null
  const items = MENU.filter((item) => item.roles.includes(user.role))

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-brand-soft bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate font-semibold text-brand-ink">{user.name}</p>
            <p className="text-xs text-muted">{ROLE_LABEL[user.role]}</p>
          </div>
          <button onClick={() => void logout()} className="text-sm font-medium text-brand">
            Salir
          </button>
        </div>
        <nav className="mx-auto flex max-w-3xl gap-1 overflow-x-auto px-2 pb-2">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end
              className={({ isActive }) =>
                cn(
                  'rounded-full px-4 py-2 text-sm whitespace-nowrap',
                  isActive ? 'bg-brand text-white' : 'text-brand-ink hover:bg-brand-soft',
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-3xl p-4">
        <Outlet />
      </main>
    </div>
  )
}

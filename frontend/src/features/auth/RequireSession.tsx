import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import type { Role } from '@/shared/api/client'
import { useSession } from './session-context'

/**
 * Protege una pantalla: sin sesión manda al ingreso; con otro rol, al inicio.
 * Es solo comodidad: el permiso real lo valida el servidor (RNF-07).
 */
export function RequireSession({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { user, loading } = useSession()
  if (loading) return <p className="p-6 text-muted">Cargando…</p>
  if (!user) return <Navigate to="/ingresar" replace />
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />
  return children
}

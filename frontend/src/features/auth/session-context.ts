import { createContext, useContext } from 'react'
import type { SessionUser } from '@/shared/api/client'

export interface SessionState {
  user: SessionUser | null
  /** true mientras se intenta recuperar la sesión al abrir la app. */
  loading: boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

export const SessionContext = createContext<SessionState | null>(null)

export function useSession(): SessionState {
  const value = useContext(SessionContext)
  if (!value) throw new Error('useSession va dentro de <SessionProvider>')
  return value
}

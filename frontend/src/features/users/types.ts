import type { Role, SessionUser } from '@/shared/api/client'

/** Fila del listado de usuarias (contrato S1 §2). */
export interface UserRow extends SessionUser {
  active: boolean
}

export const ROLE_LABEL: Record<Role, string> = { OWNER: 'Jefa', EMPLOYEE: 'Empleada' }

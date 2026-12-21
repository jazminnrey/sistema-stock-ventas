import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useSession } from '@/features/auth/session-context'
import { api, apiErrorCode, apiErrorMessage } from '@/shared/api/client'
import { ChangePasswordDialog } from './ChangePasswordDialog'
import { CreateUserForm } from './CreateUserForm'
import { ROLE_LABEL, type UserRow } from './types'

/** Acciones de cada fila: al pasar el mouse se marca con un fondo redondeado. */
const action = 'rounded-lg px-3 py-2 hover:bg-brand-soft'

/** RF-01 a RF-03: la jefa da de alta, cambia la contraseña y da de baja a las usuarias. */
export function UsersPage() {
  const { user: me } = useSession()
  const queryClient = useQueryClient()
  const users = useQuery({
    queryKey: ['users'],
    queryFn: async () => (await api.get<UserRow[]>('/users')).data,
  })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['users'] })

  // Aviso general, arriba de la pantalla: un error o la confirmación de un cambio.
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [passwordTarget, setPasswordTarget] = useState<UserRow | null>(null)

  function clearMessages() {
    setError(null)
    setNotice(null)
  }

  const toggle = useMutation({
    mutationFn: (u: UserRow) =>
      u.active ? api.delete(`/users/${u.id}`) : api.post(`/users/${u.id}/reactivate`),
    onSuccess: refresh,
    onError: (e) => {
      setError(apiErrorMessage(e))
      // La lista quedó vieja: alguien más la cambió.
      if (apiErrorCode(e) === 'USER_NOT_FOUND') refresh()
    },
  })

  function onToggle(u: UserRow) {
    clearMessages()
    toggle.mutate(u)
  }

  function onChangePassword(u: UserRow) {
    clearMessages()
    setPasswordTarget(u)
  }

  return (
    <section className="flex flex-col gap-6">
      <h1 className="page-title">Usuarios</h1>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-[rgb(190_90_70/0.35)] bg-[rgb(253_236_232/0.92)] p-3 text-sm font-semibold text-[#8a2f1f]"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-brand-line bg-brand-soft/90 p-3 text-brand-ink text-sm"
        >
          {notice}
        </p>
      )}

      <ul className="flex flex-col gap-2">
        {users.isPending && <li className="text-muted">Cargando…</li>}
        {users.data?.map((u) => (
          <li
            key={u.id}
            className="flex flex-wrap items-center justify-between gap-2 surface rounded-xl p-4"
          >
            <div className={u.active ? '' : 'opacity-50'}>
              <p className="font-semibold">{u.name}</p>
              <p className="text-sm text-muted">
                @{u.username} · {ROLE_LABEL[u.role]}
                {!u.active && ' · dada de baja'}
              </p>
            </div>
            {u.id !== me?.id && (
              <div className="flex gap-1 text-sm font-medium">
                {u.active && (
                  <button
                    className={`${action} text-brand-dark`}
                    onClick={() => onChangePassword(u)}
                  >
                    Cambiar contraseña
                  </button>
                )}
                <button className={`${action} text-brand-ink`} onClick={() => onToggle(u)}>
                  {u.active ? 'Dar de baja' : 'Reactivar'}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>

      {passwordTarget && (
        <ChangePasswordDialog
          key={passwordTarget.id}
          user={passwordTarget}
          onClose={() => setPasswordTarget(null)}
          onChanged={(u) => {
            setPasswordTarget(null)
            setNotice(`Listo: ${u.name} tiene que ingresar con la nueva contraseña`)
          }}
          onUserGone={(message) => {
            setPasswordTarget(null)
            setError(message)
            refresh()
          }}
        />
      )}

      <CreateUserForm onSubmitStart={clearMessages} onCreated={refresh} onError={setError} />
    </section>
  )
}

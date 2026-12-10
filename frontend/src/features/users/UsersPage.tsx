import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useSession } from '@/features/auth/session-context'
import { api, apiErrorMessage, type Role, type SessionUser } from '@/shared/api/client'

type UserRow = SessionUser & { active: boolean }

const ROLE_LABEL: Record<Role, string> = { OWNER: 'Jefa', EMPLOYEE: 'Empleada' }
const input = 'rounded-lg border border-brand-soft px-3 py-2 text-base'

/** RF-01 a RF-03: la jefa da de alta, cambia la contraseña y da de baja a las usuarias. */
export function UsersPage() {
  const { user: me } = useSession()
  const queryClient = useQueryClient()
  const users = useQuery({
    queryKey: ['users'],
    queryFn: async () => (await api.get<UserRow[]>('/users')).data,
  })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['users'] })

  const [error, setError] = useState<string | null>(null)
  const create = useMutation({
    mutationFn: (body: { name: string; username: string; password: string; role: Role }) =>
      api.post('/users', body),
    onSuccess: refresh,
    onError: (e) => setError(apiErrorMessage(e)),
  })
  const toggle = useMutation({
    mutationFn: (u: UserRow) =>
      u.active ? api.delete(`/users/${u.id}`) : api.post(`/users/${u.id}/reactivate`),
    onSuccess: refresh,
    onError: (e) => setError(apiErrorMessage(e)),
  })
  const changePassword = useMutation({
    mutationFn: ({ id, password }: { id: number; password: string }) =>
      api.patch(`/users/${id}`, { password }),
    onSuccess: () => setError(null),
    onError: (e) => setError(apiErrorMessage(e)),
  })

  function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formEl = event.currentTarget
    const form = new FormData(formEl)
    setError(null)
    create.mutate(
      {
        name: String(form.get('name')),
        username: String(form.get('username')).trim().toLowerCase(),
        password: String(form.get('password')),
        role: form.get('role') as Role,
      },
      { onSuccess: () => formEl.reset() },
    )
  }

  function onChangePassword(u: UserRow) {
    const password = window.prompt(`Nueva contraseña para ${u.name} (mínimo 8 caracteres)`)
    if (password) changePassword.mutate({ id: u.id, password })
  }

  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-brand-ink">Usuarias</h1>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <ul className="flex flex-col gap-2">
        {users.isPending && <li className="text-muted">Cargando…</li>}
        {users.data?.map((u) => (
          <li
            key={u.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-4 shadow-sm"
          >
            <div className={u.active ? '' : 'opacity-50'}>
              <p className="font-semibold">{u.name}</p>
              <p className="text-sm text-muted">
                @{u.username} · {ROLE_LABEL[u.role]}
                {!u.active && ' · dada de baja'}
              </p>
            </div>
            {u.id !== me?.id && (
              <div className="flex gap-3 text-sm font-medium">
                {u.active && (
                  <button className="text-brand" onClick={() => onChangePassword(u)}>
                    Cambiar contraseña
                  </button>
                )}
                <button className="text-brand-ink" onClick={() => toggle.mutate(u)}>
                  {u.active ? 'Dar de baja' : 'Reactivar'}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <form onSubmit={onCreate} className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-semibold text-brand-ink">Nueva usuaria</h2>
        <input name="name" required placeholder="Nombre" className={input} />
        <input
          name="username"
          required
          placeholder="Usuario (ej.: zoe)"
          autoCapitalize="none"
          pattern="[a-z0-9._]{3,30}"
          title="Minúsculas, números, punto o guion bajo (3 a 30)"
          className={input}
        />
        <input
          name="password"
          type="password"
          required
          minLength={8}
          placeholder="Contraseña (mínimo 8)"
          autoComplete="new-password"
          className={input}
        />
        <select name="role" defaultValue="EMPLOYEE" className={input}>
          <option value="EMPLOYEE">Empleada</option>
          <option value="OWNER">Jefa</option>
        </select>
        <button
          type="submit"
          disabled={create.isPending}
          className="rounded-xl bg-brand px-4 py-3 font-semibold text-white disabled:opacity-60"
        >
          Crear usuaria
        </button>
      </form>
    </section>
  )
}

import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { apiErrorMessage } from '@/shared/api/client'
import logo from '@/shared/assets/logo.webp'
import { useSession } from './session-context'

/** RF-04: inicio de sesión con usuario y contraseña. */
export function LoginPage() {
  const { user, login } = useSession()
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  if (user) return <Navigate to="/" replace />

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setSending(true)
    setError(null)
    try {
      await login(String(form.get('username')), String(form.get('password')))
    } catch (e) {
      setError(apiErrorMessage(e))
    } finally {
      setSending(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="flex flex-col items-center gap-3 text-center">
        <img src={logo} alt="Chicas Bonitas" className="w-full max-w-72" />
        <span className="text-lg text-muted">Stock y ventas</span>
      </h1>
      <form className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow-sm" onSubmit={onSubmit}>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted">Usuario</span>
          <input
            name="username"
            required
            autoComplete="username"
            autoCapitalize="none"
            className="rounded-lg border border-brand-soft px-3 py-3 text-base"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted">Contraseña</span>
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
            className="rounded-lg border border-brand-soft px-3 py-3 text-base"
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={sending}
          className="rounded-xl bg-brand px-4 py-3 font-semibold text-brand-ink hover:bg-brand-dark hover:text-white disabled:opacity-60"
        >
          {sending ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>
    </main>
  )
}

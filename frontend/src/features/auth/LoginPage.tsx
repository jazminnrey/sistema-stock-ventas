import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { apiErrorMessage } from '@/shared/api/client'
import { PasswordInput } from '@/shared/components/PasswordInput'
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
    <main className="flex min-h-dvh flex-col">
      {/* Arriba, el logo sobre el papel del logo, como en la franja de la app. */}
      <h1 className="bg-paper flex flex-col items-center gap-3 border-b border-nav-line px-6 py-10 text-center shadow-sm">
        <img src={logo} alt="Chicas Bonitas" className="w-full max-w-72" />
        <span className="text-lg text-muted">Stock y ventas</span>
      </h1>
      <form
        className="my-10 flex w-[min(24rem,calc(100%-2rem))] flex-col gap-4 self-center rounded-2xl bg-white p-6 shadow-sm"
        onSubmit={onSubmit}
      >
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
          <PasswordInput
            name="password"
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
          className="rounded-xl bg-gold px-4 py-3 font-semibold text-brand-ink shadow-sm hover:brightness-95 disabled:opacity-60"
        >
          {sending ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>
    </main>
  )
}

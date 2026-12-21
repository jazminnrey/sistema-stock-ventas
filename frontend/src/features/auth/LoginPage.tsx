import { useState, type CSSProperties, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { apiErrorMessage } from '@/shared/api/client'
import { PasswordInput } from '@/shared/components/PasswordInput'
import { Backdrop } from '@/app/layouts/Backdrop'
import logoName from '@/shared/assets/logo-nombre.webp'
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

  const field =
    'min-h-11 w-full rounded-xl border border-brand-line bg-white/80 px-3.5 text-base text-brand-ink outline-none focus:border-brand focus:ring-3 focus:ring-brand/20'
  return (
    <main className="relative isolate flex min-h-dvh flex-col items-center justify-center px-4 py-8">
      <Backdrop sharp={false} />
      <form
        className="glass enter flex w-full max-w-[400px] flex-col gap-4 rounded-3xl bg-[rgb(255_248_240/0.72)] px-6 pt-7.5 pb-7 sm:px-7"
        onSubmit={onSubmit}
      >
        {/* El nombre con la letra real del logo, en chocolate. */}
        <h1 className="mb-1.5 flex flex-col items-center gap-1.5">
          <span
            role="img"
            aria-label="Chicas Bonitas"
            className="block aspect-[518/108] w-[260px] max-w-full bg-[#4f3526] [mask:var(--logo)_center/contain_no-repeat]"
            style={{ '--logo': `url(${logoName})` } as CSSProperties}
          />
          <span className="text-xs font-medium tracking-[0.2em] text-muted uppercase">
            Stock y ventas
          </span>
        </h1>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13.5px] font-semibold text-brand-ink">Usuario</span>
          <input
            name="username"
            required
            autoComplete="username"
            autoCapitalize="none"
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13.5px] font-semibold text-brand-ink">Contraseña</span>
          <PasswordInput
            name="password"
            required
            autoComplete="current-password"
            className={field}
          />
        </label>
        {error && (
          <p role="alert" className="text-sm font-semibold text-[#8a2f1f]">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={sending}
          className="bg-gold min-h-11 rounded-full px-4 font-semibold text-white hover:brightness-105 disabled:opacity-60"
        >
          {sending ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>
    </main>
  )
}

/** Pantalla de inicio de sesión. Se conecta a la API en la tarea "Login con JWT" (HU-02). */
export function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-bold text-brand-ink">Ingresar</h1>
      <form className="flex flex-col gap-3" onSubmit={(e) => e.preventDefault()}>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted">Usuario</span>
          <input
            name="username"
            autoComplete="username"
            className="rounded-lg border border-brand-soft bg-white px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted">Contraseña</span>
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            className="rounded-lg border border-brand-soft bg-white px-3 py-2"
          />
        </label>
        <button
          type="submit"
          disabled
          className="rounded-xl bg-brand px-4 py-3 font-semibold text-white disabled:opacity-60"
        >
          Ingresar (próximamente)
        </button>
      </form>
    </main>
  )
}

import { Link } from 'react-router'
import { HealthStatus } from './HealthStatus'

export function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-6">
      <h1 className="text-3xl font-bold text-brand-ink">Stock y ventas</h1>
      <p className="text-muted">
        Base del proyecto publicada. Las pantallas llegan sprint a sprint.
      </p>
      <HealthStatus />
      <Link
        to="/ingresar"
        className="rounded-xl bg-brand px-4 py-3 text-center font-semibold text-white"
      >
        Ingresar
      </Link>
    </main>
  )
}

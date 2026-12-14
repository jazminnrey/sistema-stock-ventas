import { useSession } from '@/features/auth/session-context'
import { HealthStatus } from './HealthStatus'

export function HomePage() {
  const { user } = useSession()
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold text-brand-dark">Hola, {user?.name}</h1>
      <p className="text-muted">
        {user?.role === 'OWNER'
          ? 'Desde acá vas a manejar el stock, los precios, las ventas y los usuarios.'
          : 'Desde acá vas a ver el stock y cargar las ventas.'}
      </p>
      <HealthStatus />
    </section>
  )
}

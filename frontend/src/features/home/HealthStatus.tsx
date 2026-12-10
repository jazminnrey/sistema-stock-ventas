import { useQuery } from '@tanstack/react-query'
import { api } from '@/shared/api/client'

type Health = { status: 'ok'; database: 'up' }

/** Muestra si la API y la base responden. Sirve para verificar el deploy (HU-01). */
export function HealthStatus() {
  const { data, isPending, isError } = useQuery({
    queryKey: ['health'],
    queryFn: async () => (await api.get<Health>('/health')).data,
    retry: 1,
  })

  if (isPending) return <p className="text-muted">Conectando con el servidor…</p>
  if (isError) return <p className="text-red-700">El servidor no responde todavía.</p>
  return (
    <p className="text-green-700">
      Servidor {data.status === 'ok' ? 'funcionando' : 'con problemas'} · base de datos{' '}
      {data.database === 'up' ? 'conectada' : 'sin conexión'}
    </p>
  )
}

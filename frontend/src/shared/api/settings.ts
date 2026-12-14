import { useQuery } from '@tanstack/react-query'
import { api } from './client'

/** Configuración del local (contrato S2 §2). Solo la jefa la puede leer. */
export interface StoreSettings {
  defaultCardSurchargePct: number
  lowStockThreshold: number
}

export const settingsKey = ['settings'] as const

/** GET /settings (§3.6.1). La usan la configuración y el formulario de prenda. */
export function useStoreSettings() {
  return useQuery({
    queryKey: settingsKey,
    queryFn: async () => (await api.get<StoreSettings>('/settings')).data,
  })
}

/** PATCH /settings (§3.6.2). */
export async function updateStoreSettings(body: Partial<StoreSettings>) {
  return (await api.patch<StoreSettings>('/settings', body)).data
}

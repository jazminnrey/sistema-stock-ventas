import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'

/**
 * Cliente HTTP de la API.
 * - El access token vive solo en memoria (no en localStorage) y va en Authorization.
 * - El token de renovación es una cookie httpOnly: withCredentials la manda sola.
 * - Si una llamada vuelve 401, se renueva la sesión una vez y se reintenta.
 */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  withCredentials: true,
})

export type Role = 'OWNER' | 'EMPLOYEE'
export interface SessionUser {
  id: number
  name: string
  username: string
  role: Role
}
interface SessionResponse {
  accessToken: string
  user: SessionUser
}

let accessToken: string | null = null
let onSessionLost: () => void = () => {}
let refreshing: Promise<SessionResponse> | null = null

export function setAccessToken(token: string | null) {
  accessToken = token
}
export function setOnSessionLost(handler: () => void) {
  onSessionLost = handler
}

/** Una sola renovación a la vez aunque fallen varias llamadas juntas. */
export function refreshSession(): Promise<SessionResponse> {
  refreshing ??= api
    .post<SessionResponse>('/auth/refresh')
    .then((r) => {
      accessToken = r.data.accessToken
      return r.data
    })
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`
  return config
})

api.interceptors.response.use(undefined, async (error: AxiosError) => {
  const config = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined
  const isAuthCall = config?.url?.startsWith('/auth/')
  if (error.response?.status !== 401 || !config || config._retried || isAuthCall) {
    throw error
  }
  config._retried = true
  try {
    await refreshSession()
  } catch {
    accessToken = null
    onSessionLost()
    throw error
  }
  return api(config)
})

/** Mensaje de error de la API para mostrar en pantalla. */
export function apiErrorMessage(error: unknown, fallback = 'Algo salió mal. Probá de nuevo.') {
  if (error instanceof AxiosError) {
    const message = error.response?.data?.message
    if (Array.isArray(message)) return message.join('. ')
    if (typeof message === 'string') return message
    if (!error.response) return 'No hay conexión con el servidor.'
  }
  return fallback
}

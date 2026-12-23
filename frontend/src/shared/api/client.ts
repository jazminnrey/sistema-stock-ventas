import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'

/**
 * Cliente HTTP de la API.
 * - El access token vive solo en memoria (no en localStorage) y va en Authorization.
 * - El token de renovación es una cookie httpOnly: withCredentials la manda sola.
 * - Si una llamada vuelve UNAUTHENTICATED o SESSION_EXPIRED, se renueva la sesión una vez y se reintenta.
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

/** Los `code` de error de la API (contrato S1 §5.1, S2 §5 y S3 §5). */
export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'INVALID_CREDENTIALS'
  | 'UNAUTHENTICATED'
  | 'SESSION_EXPIRED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'USER_NOT_FOUND'
  | 'USERNAME_TAKEN'
  | 'CANNOT_CHANGE_OWN_ROLE'
  | 'CANNOT_DEACTIVATE_SELF'
  | 'LAST_OWNER'
  | 'INTERNAL_ERROR'
  // Sprint 2
  | 'PRODUCT_NOT_FOUND'
  | 'PRODUCT_CODE_TAKEN'
  | 'CATEGORY_NOT_FOUND'
  | 'CATEGORY_NAME_TAKEN'
  | 'SIZE_NOT_FOUND'
  | 'DUPLICATE_VARIANT'
  | 'VARIANT_EXISTS'
  | 'VARIANT_NOT_FOUND'
  | 'VARIANT_HAS_STOCK'
  // Sprint 3
  | 'VARIANT_NOT_AVAILABLE'
  | 'DUPLICATE_ITEM'
  | 'INSUFFICIENT_STOCK'
  | 'PAYMENTS_TOTAL_MISMATCH'
  | 'SALE_NOT_FOUND'
  // Sprint 4 (HU-29 y HU-16, contrato S4 §5)
  | 'SUPPLIER_NAME_TAKEN'
  | 'SUPPLIER_NOT_FOUND'
  | 'CASH_ONLY_ITEM'
  | 'DUPLICATE_QUANTITY_PRICE'
  | 'UNASSIGNED_SIZE_NOT_ALLOWED'
  // Sprint 5 (HU-26, contrato S5 §5)
  | 'CLOSED_DAY_EXISTS'
  | 'CLOSED_DAY_NOT_FOUND'
  | 'EXCHANGE_NOT_ALLOWED'
  | 'SAME_VARIANT'
  | 'EXCHANGE_EXPIRED'
  | 'RETURN_QUANTITY_EXCEEDED'
  | 'EXCHANGE_QUOTE_CHANGED'
  | 'REQUEST_ID_REUSED'
  | 'EXCHANGE_NOT_FOUND'
  | 'STORE_CREDIT_NOT_FOUND'
  | 'CASH_NOT_ENABLED'
  | 'RESERVE_NOT_INITIALIZED'
  | 'RESERVE_ALREADY_INITIALIZED'
  | 'CASH_SESSION_EXISTS'
  | 'CASH_SESSION_REQUIRED'
  | 'CASH_SESSION_CHANGED'
  | 'CASH_OPENING_REASON_REQUIRED'
  | 'CASH_INSUFFICIENT_FUNDS'
  | 'CASH_CLOSE_PENDING'
  | 'CASH_ATTEMPT_CHANGED'
  | 'CASH_REQUEST_CONFLICT'
  | 'SALE_HAS_EXCHANGE'

/** Cuerpo de todo error de la API (contrato S1 §5). */
export interface ApiErrorBody {
  statusCode: number
  code: ErrorCode
  /** `string[]` solo con VALIDATION_ERROR. */
  message: string | string[]
}

/**
 * El `code` del error de la API, o `null` si no hubo respuesta (sin conexión) o no es un error
 * de la API. Las pantallas deciden por esto, nunca por el texto (contrato §5).
 */
export function apiErrorCode(error: unknown): ErrorCode | null {
  if (error instanceof AxiosError) {
    const code = (error.response?.data as Partial<ApiErrorBody> | undefined)?.code
    if (typeof code === 'string') return code
  }
  return null
}

/** Sin token o con el token vencido: se puede intentar renovar la sesión con la cookie. */
const RENEWABLE: ErrorCode[] = ['UNAUTHENTICATED', 'SESSION_EXPIRED']

api.interceptors.response.use(undefined, async (error: AxiosError) => {
  // Al bajar un archivo (responseType 'blob', HU-13) el error también llega como blob: se lee como JSON para
  // que se pueda decidir por `code` y mostrar el `message`, como en cualquier otra llamada.
  const data = error.response?.data
  if (error.response && data instanceof Blob && data.type.includes('json')) {
    try {
      error.response.data = JSON.parse(await data.text())
    } catch {
      // No era JSON: queda como vino.
    }
  }
  const config = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined
  const isAuthCall = config?.url?.startsWith('/auth/')
  const code = apiErrorCode(error)
  if (!code || !RENEWABLE.includes(code) || !config || config._retried || isAuthCall) {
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

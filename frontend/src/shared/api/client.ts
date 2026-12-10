import axios from 'axios'

/** Cliente HTTP de la API. withCredentials manda la cookie de sesión (token de renovación). */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  withCredentials: true,
})

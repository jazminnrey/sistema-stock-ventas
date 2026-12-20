import { useMutation } from '@tanstack/react-query'
import { api } from './client'

/**
 * Baja un archivo de la API con la sesión (HU-13, exportar). Un enlace común no sirve: el token vive solo en
 * memoria y no viajaría. Se guarda con el nombre que manda el backend en `Content-Disposition`.
 */
export async function downloadFile(url: string, params?: Record<string, string>) {
  const res = await api.get<Blob>(url, { params, responseType: 'blob' })
  const disposition = String(res.headers['content-disposition'] ?? '')
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? 'archivo.xlsx'
  const href = URL.createObjectURL(res.data)
  const link = document.createElement('a')
  link.href = href
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

/** `mutate({ url, params })` baja el archivo; `isPending` y `error` para el botón. */
export function useDownload() {
  return useMutation({
    mutationFn: ({ url, params }: { url: string; params?: Record<string, string> }) =>
      downloadFile(url, params),
  })
}

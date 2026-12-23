import { ArrowLeft } from 'lucide-react'
import { useNavigate } from 'react-router'

/**
 * "Volver" arriba de cada pantalla (pedido de jazmin, 23/12/2026): vuelve a la pantalla anterior; si se
 * entró directo (sin pantalla anterior en la app), vuelve al inicio.
 */
export function BackButton() {
  const navigate = useNavigate()
  return (
    <button
      type="button"
      onClick={() => {
        const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
        if (idx > 0) void navigate(-1)
        else void navigate('/')
      }}
      className="mb-3 inline-flex min-h-10 items-center gap-1.5 rounded-full border border-brand-line bg-white/60 px-3.5 text-sm font-medium text-brand-ink hover:bg-white/90"
    >
      <ArrowLeft aria-hidden="true" strokeWidth={1.7} className="size-4" />
      Volver
    </button>
  )
}

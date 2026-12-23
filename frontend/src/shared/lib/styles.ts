import { cn } from '@/shared/lib/utils'

/** Clases de las pantallas de ventas y de cambios. */

export const field =
  'min-h-11 w-full rounded-xl border border-brand-line bg-white/80 px-3.5 text-base text-brand-ink outline-none placeholder:text-[#8a7463] focus:border-brand focus:ring-3 focus:ring-brand/20'
export const card = 'surface rounded-2xl p-4 sm:p-5'
export const primaryButton =
  'bg-gold min-h-11 rounded-full px-5 py-2.5 font-semibold text-white hover:brightness-105 disabled:opacity-50'
export const secondaryButton =
  'min-h-11 rounded-full border border-brand-line bg-white/70 px-4.5 py-2 font-semibold text-brand-ink hover:bg-white/95 disabled:opacity-60'
export const alertClass =
  'rounded-xl border border-[rgb(190_90_70/0.35)] bg-[rgb(253_236_232/0.92)] p-3 text-sm font-semibold text-[#8a2f1f]'

/** Botón de una opción (lugar de venta, medio de pago o cuotas): ámbar si está elegido. */
export const optionClass = (selected: boolean) =>
  cn(
    'min-h-11 rounded-xl border px-3 py-2 font-semibold transition-colors',
    selected
      ? 'border-brand bg-brand text-white shadow-[inset_0_1px_0_rgb(255_225_190/0.35),0_6px_14px_-8px_rgb(110_64_30/0.75)]'
      : 'border-brand-line bg-white/75 text-brand-ink hover:border-brand hover:bg-brand-soft',
  )

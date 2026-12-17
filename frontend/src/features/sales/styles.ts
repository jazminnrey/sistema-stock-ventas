import { cn } from '@/shared/lib/utils'

/** Clases de las pantallas de ventas. */

export const field =
  'min-h-11 w-full rounded-xl border border-brand-soft bg-white px-3.5 text-base text-brand-ink'
export const card =
  'rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgb(74_59_42/0.06),0_8px_24px_rgb(74_59_42/0.05)] sm:p-5'
export const primaryButton =
  'min-h-11 rounded-xl bg-gold px-4 py-3 font-semibold text-brand-ink shadow-sm hover:brightness-95 disabled:opacity-60'
export const secondaryButton =
  'min-h-11 rounded-xl border border-brand bg-white px-4 py-2 font-semibold text-brand-ink shadow-sm hover:bg-brand-soft disabled:opacity-60'
export const alertClass = 'rounded-lg bg-red-50 p-3 text-sm text-red-700'

/** Botón de una opción (lugar de venta, medio de pago o cuotas): dorado si está elegido. */
export const optionClass = (selected: boolean) =>
  cn(
    'min-h-11 rounded-xl border px-3 py-2 font-semibold',
    selected
      ? 'border-brand bg-gold text-brand-ink shadow-sm'
      : 'border-brand-soft bg-white text-brand-ink hover:bg-brand-soft',
  )

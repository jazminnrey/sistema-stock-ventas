/** Clases y ayudas compartidas por los formularios de prendas. */

export const inputClass =
  'min-h-11 w-full rounded-xl border border-brand-line bg-white/80 px-3.5 text-base text-brand-ink outline-none placeholder:text-[#8a7463] focus:border-brand focus:ring-3 focus:ring-brand/20'
export const errorClass = 'text-sm font-semibold text-[#8a2f1f]'
export const primaryButton =
  'bg-gold min-h-11 rounded-full px-5 py-2.5 font-semibold text-white hover:brightness-105 disabled:opacity-50'
export const ghostButton =
  'min-h-11 rounded-full px-4.5 py-2 font-semibold text-brand-ink hover:bg-white/70 disabled:opacity-60'

/** Props de accesibilidad de un input con su error debajo. */
export function describedBy(id: string, error: string | undefined) {
  return {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-error` : undefined,
  }
}

/** Clases y ayudas compartidas por los formularios de prendas. */

export const inputClass = 'w-full rounded-lg border border-brand-soft bg-white px-3 py-2 text-base'
export const errorClass = 'text-sm text-red-700'
export const primaryButton =
  'rounded-xl bg-gold px-4 py-3 font-semibold text-brand-ink shadow-sm hover:brightness-95 disabled:opacity-60'
export const ghostButton =
  'rounded-xl px-4 py-3 font-semibold text-brand-ink hover:bg-brand-soft disabled:opacity-60'

/** Props de accesibilidad de un input con su error debajo. */
export function describedBy(id: string, error: string | undefined) {
  return {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-error` : undefined,
  }
}

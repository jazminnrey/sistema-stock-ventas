import {
  useFieldArray,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from 'react-hook-form'
import { selectableSizes, useSizes } from '@/shared/api/catalog'
import { apiErrorMessage } from '@/shared/api/client'
import { Field } from './Field'
import { describedBy, errorClass, inputClass } from './styles'
import { emptyVariant, type ProductFormValues } from './form'

interface Props {
  control: Control<ProductFormValues>
  register: UseFormRegister<ProductFormValues>
  errors: FieldErrors<ProductFormValues>['variants']
  /** Error del servidor sobre las variantes (DUPLICATE_VARIANT, SIZE_NOT_FOUND, UNASSIGNED_SIZE_NOT_ALLOWED). */
  serverError: string | null
}

/** Talles del alta: talle + color + cantidad inicial (RF-07, CA-03.5). */
export function VariantsEditor({ control, register, errors, serverError }: Props) {
  const sizes = useSizes()
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'variants',
  })

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2 font-semibold text-brand-ink">Talles</legend>

      {fields.map((field, i) => {
        const e = errors?.[i]
        const id = (name: string) => `variant-${i}-${name}`
        return (
          <div
            key={field.id}
            className="flex flex-wrap items-start gap-2 rounded-xl border border-brand-line bg-white/50 p-3"
          >
            <Field id={id('size')} label="Talle" error={e?.sizeId?.message} className="w-28">
              <select
                className={inputClass}
                {...describedBy(id('size'), e?.sizeId?.message)}
                {...register(`variants.${i}.sizeId`)}
              >
                <option value="">{sizes.isPending ? 'Cargando…' : 'Elegí'}</option>
                {selectableSizes(sizes.data).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              id={id('color')}
              label="Color (opcional)"
              error={e?.color?.message}
              className="min-w-32 flex-1"
            >
              <input
                autoComplete="off"
                className={inputClass}
                {...describedBy(id('color'), e?.color?.message)}
                {...register(`variants.${i}.color`)}
              />
            </Field>
            <Field id={id('stock')} label="Cantidad" error={e?.stock?.message} className="w-24">
              <input
                inputMode="numeric"
                autoComplete="off"
                className={inputClass}
                {...describedBy(id('stock'), e?.stock?.message)}
                {...register(`variants.${i}.stock`)}
              />
            </Field>
            <button
              type="button"
              className="mt-7 rounded-lg px-3 py-2 text-sm font-medium text-brand-ink hover:bg-brand-soft"
              onClick={() => remove(i)}
            >
              Quitar
            </button>
          </div>
        )
      })}

      {sizes.isError && <p className={errorClass}>{apiErrorMessage(sizes.error)}</p>}
      {serverError && (
        <p role="alert" className={errorClass}>
          {serverError}
        </p>
      )}
      <button
        type="button"
        className="self-start min-h-11 rounded-full border border-brand-line bg-white/70 px-4.5 py-2 font-semibold text-brand-ink hover:bg-white/95 disabled:opacity-60"
        onClick={() => append(emptyVariant)}
      >
        + Agregar talle
      </button>
    </fieldset>
  )
}

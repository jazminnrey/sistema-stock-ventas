import {
  useFieldArray,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from 'react-hook-form'
import { Field } from './Field'
import { emptyQuantityPrice, MAX_QUANTITY_PRICES, type ProductFormValues } from './form'
import { describedBy, errorClass, inputClass } from './styles'

interface Props {
  control: Control<ProductFormValues>
  register: UseFormRegister<ProductFormValues>
  errors: FieldErrors<ProductFormValues>['quantityPrices']
  /** Error del servidor (DUPLICATE_QUANTITY_PRICE). */
  serverError: string | null
  /** "Solo contado": se paga solo con efectivo o QR. */
  cashOnly: boolean
}

/** Precios por cantidad: cuánto se cobra en total por llevar 2, 3 o más (RF-07, CA-29.5). */
export function QuantityPricesEditor({ control, register, errors, serverError, cashOnly }: Props) {
  const { fields, append, remove } = useFieldArray({ control, name: 'quantityPrices' })

  return (
    <fieldset className="flex flex-col gap-3" aria-describedby="quantity-prices-hint">
      <legend className="mb-1 font-semibold text-brand-ink">Precios por cantidad (opcional)</legend>
      <p id="quantity-prices-hint" className="text-sm text-muted">
        Cuánto se cobra en total por llevar esa cantidad, en efectivo
        {cashOnly ? ' o QR.' : ', débito, transferencia o QR.'}
      </p>

      {fields.map((row, i) => {
        const e = errors?.[i]
        const id = (name: string) => `quantity-price-${i}-${name}`
        return (
          <div
            key={row.id}
            className="flex flex-wrap items-start gap-2 rounded-xl border border-brand-line bg-white/50 p-3"
          >
            <Field
              id={id('quantity')}
              label="Cantidad"
              error={e?.quantity?.message}
              className="w-24"
            >
              <input
                inputMode="numeric"
                autoComplete="off"
                className={inputClass}
                {...describedBy(id('quantity'), e?.quantity?.message)}
                {...register(`quantityPrices.${i}.quantity`)}
              />
            </Field>
            <Field
              id={id('total')}
              label="Total"
              error={e?.totalPrice?.message}
              className="min-w-28 flex-1"
            >
              <input
                inputMode="decimal"
                autoComplete="off"
                className={inputClass}
                {...describedBy(id('total'), e?.totalPrice?.message)}
                {...register(`quantityPrices.${i}.totalPrice`)}
              />
            </Field>
            <button
              type="button"
              aria-label={`Quitar precio por cantidad ${i + 1}`}
              className="min-h-11 rounded-lg sm:mt-6 px-3 py-2 text-sm font-medium text-brand-ink hover:bg-brand-soft"
              onClick={() => remove(i)}
            >
              Quitar
            </button>
          </div>
        )
      })}

      {serverError && (
        <p role="alert" className={errorClass}>
          {serverError}
        </p>
      )}
      {fields.length < MAX_QUANTITY_PRICES && (
        <button
          type="button"
          className="self-start min-h-11 rounded-full border border-brand-line bg-white/70 px-4.5 py-2 font-semibold text-brand-ink hover:bg-white/95 disabled:opacity-60"
          onClick={() => append(emptyQuantityPrice)}
        >
          + Agregar cantidad
        </button>
      )}
    </fieldset>
  )
}

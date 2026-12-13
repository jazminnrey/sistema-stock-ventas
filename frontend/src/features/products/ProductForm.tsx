import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { apiErrorCode, apiErrorMessage } from '@/shared/api/client'
import { createProduct, updateProduct } from './api'
import { CategorySelect } from './CategorySelect'
import { Field } from './Field'
import { describedBy, errorClass, ghostButton, inputClass, primaryButton } from './styles'
import {
  emptyProduct,
  productSchema,
  toCreateBody,
  toUpdateBody,
  valuesFrom,
  type ProductFormValues,
} from './form'
import type { ProductOwner } from './types'
import { VariantsEditor } from './VariantsEditor'

interface Props {
  /** Sin prenda: alta (RF-07). Con prenda: edición (RF-08), sin talles ni stock. */
  product?: ProductOwner
  onSaved: (product: ProductOwner) => void
  /** Error que no es de un campo (por ejemplo PRODUCT_NOT_FOUND): lo muestra la pantalla. */
  onError: (message: string) => void
  onSubmitStart: () => void
  onCancel?: () => void
}

type MoneyField = 'cost' | 'cashPrice' | 'promoPrice' | 'cardSurchargePct' | 'cardPrice'

/** Formulario de prenda, solo de la jefa (prototipo: "Prenda nueva" y "Editar precios"). */
export function ProductForm({ product, onSaved, onError, onSubmitStart, onCancel }: Props) {
  const editing = product !== undefined
  const queryClient = useQueryClient()
  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: product ? valuesFrom(product) : emptyProduct,
  })
  const { errors, dirtyFields } = form.formState
  const [variantsError, setVariantsError] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: (values: ProductFormValues) =>
      product
        ? updateProduct(product.id, toUpdateBody(values, dirtyFields))
        : createProduct(toCreateBody(values)),
    onSuccess: (saved) => {
      // Quedan cargados los valores que guardó el backend (por ejemplo, el precio tarjeta calculado).
      if (editing) form.reset(valuesFrom(saved))
      onSaved(saved)
    },
    onError: (error) => {
      const message = apiErrorMessage(error)
      switch (apiErrorCode(error)) {
        case 'PRODUCT_CODE_TAKEN':
          form.setError('code', { message })
          break
        case 'CATEGORY_NOT_FOUND':
          // La dieron de baja o no existe: se recarga la lista.
          form.setError('categoryId', { message })
          void queryClient.invalidateQueries({ queryKey: ['categories'] })
          break
        case 'DUPLICATE_VARIANT':
        case 'SIZE_NOT_FOUND':
          setVariantsError(message)
          break
        case 'VALIDATION_ERROR':
          form.setError('root', { message })
          break
        default:
          // PRODUCT_NOT_FOUND, FORBIDDEN, INTERNAL_ERROR o sin conexión.
          onError(message)
      }
    },
  })

  function moneyField(
    name: MoneyField,
    label: string,
    extra: { placeholder?: string; hint?: string } = {},
  ) {
    const id = `product-${name}`
    const error = errors[name]?.message
    return (
      <Field id={id} label={label} error={error} hint={extra.hint} className="min-w-32 flex-1">
        <input
          inputMode="decimal"
          autoComplete="off"
          placeholder={extra.placeholder}
          className={inputClass}
          {...describedBy(id, error)}
          {...form.register(name)}
        />
      </Field>
    )
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4 rounded-2xl bg-white p-4 shadow-sm"
      onSubmit={form.handleSubmit((values) => {
        onSubmitStart()
        setVariantsError(null)
        save.mutate(values)
      })}
    >
      {!editing && <h2 className="text-lg font-semibold text-brand-ink">Prenda nueva</h2>}

      <div className="flex flex-wrap gap-3">
        <Field
          id="product-code"
          label="Código"
          error={errors.code?.message}
          className="min-w-32 flex-1"
        >
          <input
            placeholder="CB112-01"
            autoComplete="off"
            autoCapitalize="characters"
            className={inputClass}
            {...describedBy('product-code', errors.code?.message)}
            {...form.register('code')}
          />
        </Field>
        <Field
          id="product-name"
          label="Nombre"
          error={errors.name?.message}
          className="min-w-48 flex-[2]"
        >
          <input
            placeholder="Ej.: Vestido lino blanco"
            autoComplete="off"
            className={inputClass}
            {...describedBy('product-name', errors.name?.message)}
            {...form.register('name')}
          />
        </Field>
      </div>

      <Controller
        control={form.control}
        name="categoryId"
        render={({ field }) => (
          <CategorySelect
            value={field.value}
            onChange={(id) => field.onChange(id)}
            error={errors.categoryId?.message}
          />
        )}
      />

      <div className="flex flex-wrap gap-3">
        {moneyField('cost', 'Costo')}
        {moneyField('cashPrice', 'Efectivo')}
        {moneyField('promoPrice', 'Promo (opcional)', {
          placeholder: 'Sin promo',
        })}
      </div>
      <div className="flex flex-wrap gap-3">
        {/* En la edición vaciar estos campos no cambia nada, así que no llevan estas ayudas. */}
        {moneyField(
          'cardSurchargePct',
          'Recargo tarjeta (%)',
          editing ? {} : { placeholder: 'Vacío = el del local' },
        )}
        {moneyField(
          'cardPrice',
          'Precio tarjeta (opcional)',
          editing ? {} : { hint: 'Si lo dejás vacío, se calcula solo' },
        )}
      </div>

      {!editing && (
        <VariantsEditor
          control={form.control}
          register={form.register}
          errors={errors.variants}
          serverError={variantsError}
        />
      )}

      {errors.root && (
        <p role="alert" className={errorClass}>
          {errors.root.message}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={save.isPending} className={primaryButton}>
          {save.isPending ? 'Guardando…' : editing ? 'Guardar cambios' : 'Guardar prenda'}
        </button>
        {onCancel && (
          <button type="button" className={ghostButton} onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  )
}

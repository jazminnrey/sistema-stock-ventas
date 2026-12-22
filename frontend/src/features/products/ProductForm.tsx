import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import type { ProductOwner } from '@/shared/api/catalog'
import { apiErrorCode, apiErrorMessage } from '@/shared/api/client'
import { suppliersKey } from '@/shared/api/catalog'
import { useStoreSettings } from '@/shared/api/settings'
import { toInput } from '@/shared/lib/amount'
import { money } from '@/shared/lib/format'
import { cn } from '@/shared/lib/utils'
import { createProduct, updateProduct } from './api'
import { cardPricePreview } from './card-price-preview'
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
import { QuantityPricesEditor } from './QuantityPricesEditor'
import { SupplierSelect } from './SupplierSelect'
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

/** Los % que sugiere el prototipo; la jefa puede escribir cualquier otro de 0 a 200. */
const SURCHARGE_SUGGESTIONS = [35, 30, 28, 25, 20]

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
  const [quantityPricesError, setQuantityPricesError] = useState<string | null>(null)
  // Los precios por cantidad guardados: se mandan solo si cambiaron.
  const [savedQuantityPrices, setSavedQuantityPrices] = useState(
    () => (product ? valuesFrom(product) : emptyProduct).quantityPrices,
  )

  // En el alta, el % arranca con el del local (RF-17), como en el prototipo.
  const settings = useStoreSettings()
  const defaultPct = editing ? undefined : settings.data?.defaultCardSurchargePct
  useEffect(() => {
    if (defaultPct === undefined || form.getFieldState('cardSurchargePct').isDirty) return
    form.resetField('cardSurchargePct', { defaultValue: toInput(defaultPct) })
  }, [defaultPct, form])

  // Vista previa del precio tarjeta (RF-17.1): sobre el efectivo, nunca sobre la promo (#9).
  // Con "solo contado" no hay precio tarjeta (S4 §3.10.2): ni vista previa ni recálculo.
  const [cashPrice, cardSurchargePct, cashOnly] = useWatch({
    control: form.control,
    name: ['cashPrice', 'cardSurchargePct', 'cashOnly'],
  })
  const preview = cashOnly ? null : cardPricePreview(cashPrice, cardSurchargePct ?? '')
  const willRecalculate =
    editing &&
    (dirtyFields.cashPrice || dirtyFields.cardSurchargePct) &&
    !dirtyFields.cardPrice &&
    preview !== null

  const save = useMutation({
    mutationFn: (values: ProductFormValues) =>
      product
        ? updateProduct(product.id, toUpdateBody(values, dirtyFields, savedQuantityPrices))
        : createProduct(toCreateBody(values)),
    onSuccess: (saved) => {
      // Quedan cargados los valores que guardó el backend (por ejemplo, el precio tarjeta calculado).
      if (editing) {
        const values = valuesFrom(saved)
        form.reset(values)
        setSavedQuantityPrices(values.quantityPrices)
      }
      onSaved(saved)
    },
    onError: (error) => {
      const message = apiErrorMessage(error)
      switch (apiErrorCode(error)) {
        case 'PRODUCT_CODE_TAKEN':
          form.setError('code', { message })
          break
        case 'SUPPLIER_NOT_FOUND':
          // Lo dieron de baja o no existe: se recarga la lista (S4 §3.10.2).
          form.setError('supplierId', { message })
          void queryClient.invalidateQueries({ queryKey: suppliersKey })
          break
        case 'CATEGORY_NOT_FOUND':
          // La dieron de baja o no existe: se recarga la lista.
          form.setError('categoryId', { message })
          void queryClient.invalidateQueries({ queryKey: ['categories'] })
          break
        case 'DUPLICATE_VARIANT':
        case 'SIZE_NOT_FOUND':
        case 'UNASSIGNED_SIZE_NOT_ALLOWED':
          setVariantsError(message)
          break
        case 'DUPLICATE_QUANTITY_PRICE':
          setQuantityPricesError(message)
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
    extra: { placeholder?: string; hint?: string; list?: string; disabled?: boolean } = {},
  ) {
    const id = `product-${name}`
    const error = errors[name]?.message
    return (
      <Field id={id} label={label} error={error} hint={extra.hint} className="min-w-32 flex-1">
        <input
          inputMode="decimal"
          autoComplete="off"
          placeholder={extra.placeholder}
          list={extra.list}
          className={cn(inputClass, 'disabled:opacity-50')}
          {...describedBy(id, error)}
          {...form.register(name, { disabled: extra.disabled })}
        />
      </Field>
    )
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4 surface rounded-2xl p-4 sm:p-5"
      onSubmit={form.handleSubmit((values) => {
        onSubmitStart()
        setVariantsError(null)
        setQuantityPricesError(null)
        save.mutate(values)
      })}
    >
      {!editing && (
        <h2 className="font-serif text-[19px] font-semibold text-brand-ink">Prenda nueva</h2>
      )}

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

      <Controller
        control={form.control}
        name="supplierId"
        render={({ field }) => (
          <SupplierSelect
            value={field.value}
            onChange={(id) => field.onChange(id)}
            error={errors.supplierId?.message}
          />
        )}
      />

      {/* "Solo contado" (HU-29): sin precio tarjeta ni recargo; se paga con efectivo o QR. */}
      <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-semibold text-brand-ink">
        <input
          type="checkbox"
          className="size-5 accent-brand-dark"
          {...form.register('cashOnly')}
        />
        Solo contado (solo efectivo o QR)
      </label>

      <div className="flex flex-wrap gap-3">
        {moneyField('cost', 'Costo')}
        {moneyField('cashPrice', 'Efectivo')}
        {moneyField('promoPrice', 'Promo (opcional)', {
          placeholder: 'Sin promo',
        })}
      </div>
      <div className="flex flex-wrap gap-3">
        {moneyField(
          'cardSurchargePct',
          'Recargo tarjeta (%)',
          // En la edición vaciarlo no cambia nada, así que no lleva esa ayuda.
          editing
            ? { list: 'surcharge-suggestions', disabled: cashOnly }
            : {
                placeholder: 'Vacío = el del local',
                list: 'surcharge-suggestions',
                disabled: cashOnly,
              },
        )}
        {moneyField(
          'cardPrice',
          'Precio tarjeta (opcional)',
          cashOnly
            ? { disabled: true }
            : editing
              ? { hint: willRecalculate ? `Al guardar se recalcula: ${money(preview)}` : undefined }
              : {
                  placeholder: preview === null ? undefined : money(preview),
                  hint: 'Si lo dejás vacío, se calcula solo',
                },
        )}
        <datalist id="surcharge-suggestions">
          {SURCHARGE_SUGGESTIONS.map((pct) => (
            <option key={pct} value={pct} />
          ))}
        </datalist>
      </div>

      <QuantityPricesEditor
        control={form.control}
        register={form.register}
        errors={errors.quantityPrices}
        serverError={quantityPricesError}
        cashOnly={cashOnly}
      />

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

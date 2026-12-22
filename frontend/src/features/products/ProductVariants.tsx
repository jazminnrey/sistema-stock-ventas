import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { type ProductOwner, selectableSizes, useSizes, type Variant } from '@/shared/api/catalog'
import { apiErrorCode, apiErrorMessage } from '@/shared/api/client'
import { stockMarkClass } from '@/shared/lib/stock-status'
import { cn } from '@/shared/lib/utils'
import { addVariant, deactivateVariant, productKey } from './api'
import { Field } from './Field'
import { describedBy, errorClass, inputClass, primaryButton } from './styles'
import { emptyVariant, toVariantBody, variantSchema, type VariantFormValues } from './form'

interface Props {
  product: ProductOwner
  onNotice: (message: string) => void
  onActionStart: () => void
}

/** El estado con texto: el color no es la única señal (regla 12). */
function statusLabel(v: Variant) {
  if (!v.active) return 'Dado de baja'
  if (v.status === 'OUT') return 'Sin stock'
  if (v.status === 'LOW') return 'Poco stock'
  return null
}

/** Talles de una prenda que ya existe: agregar uno (RF-10.1) y darlo de baja (RF-10.2). */
export function ProductVariants({ product, onNotice, onActionStart }: Props) {
  const queryClient = useQueryClient()
  const sizes = useSizes()
  const refresh = () => queryClient.invalidateQueries({ queryKey: productKey(product.id) })
  const [listError, setListError] = useState<string | null>(null)

  const form = useForm<VariantFormValues>({
    resolver: zodResolver(variantSchema),
    defaultValues: emptyVariant,
  })
  const { errors } = form.formState

  const add = useMutation({
    mutationFn: (values: VariantFormValues) => addVariant(product.id, toVariantBody(values)),
    onSuccess: async () => {
      form.reset(emptyVariant)
      await refresh()
      onNotice('Talle agregado.')
    },
    onError: (e) => {
      const message = apiErrorMessage(e)
      switch (apiErrorCode(e)) {
        case 'SIZE_NOT_FOUND':
        case 'UNASSIGNED_SIZE_NOT_ALLOWED':
          form.setError('sizeId', { message })
          break
        default:
          // VARIANT_EXISTS, PRODUCT_NOT_FOUND, VALIDATION_ERROR, FORBIDDEN…
          form.setError('root', { message })
      }
    },
  })

  const remove = useMutation({
    mutationFn: (variantId: number) => deactivateVariant(product.id, variantId),
    onSuccess: refresh,
    onError: (e) => {
      setListError(apiErrorMessage(e))
      // VARIANT_HAS_STOCK o VARIANT_NOT_FOUND: lo que se ve quedó viejo.
      void refresh()
    },
  })

  return (
    <section className="flex flex-col gap-3 surface rounded-2xl p-4 sm:p-5">
      <h2 className="font-serif text-[19px] font-semibold text-brand-ink">Talles</h2>

      {product.variants.length === 0 ? (
        <p className="text-muted">Todavía no tiene talles.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {product.variants.map((v) => {
            const status = statusLabel(v)
            return (
              <li
                key={v.id}
                className={cn(
                  'flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-line bg-white/50 p-3',
                  !v.active && 'opacity-60',
                )}
              >
                <div>
                  <p className="font-semibold">
                    {v.size.label}
                    {v.color && <span className="font-normal"> · {v.color}</span>}
                  </p>
                  <p className="text-sm text-muted">
                    {v.stock} en stock
                    {status && (
                      <>
                        {' · '}
                        <span className={cn('font-medium', stockMarkClass(v))}>{status}</span>
                      </>
                    )}
                  </p>
                </div>
                {/* Solo se da de baja con stock 0 (decisión #5). */}
                {v.active && v.stock === 0 && (
                  <button
                    type="button"
                    className="rounded-lg px-3 py-2 text-sm font-medium text-brand-ink hover:bg-brand-soft"
                    disabled={remove.isPending}
                    onClick={() => {
                      onActionStart()
                      setListError(null)
                      remove.mutate(v.id)
                    }}
                  >
                    Dar de baja
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {listError && (
        <p role="alert" className={errorClass}>
          {listError}
        </p>
      )}

      <form
        noValidate
        className="flex flex-col gap-2 border-t border-brand-line/70 pt-3"
        onSubmit={form.handleSubmit((values) => {
          onActionStart()
          setListError(null)
          add.mutate(values)
        })}
      >
        <h3 className="font-semibold text-brand-ink">Agregar talle</h3>
        <div className="flex flex-wrap items-start gap-2">
          <Field
            id="new-variant-size"
            label="Talle"
            error={errors.sizeId?.message}
            className="w-28"
          >
            <select
              className={inputClass}
              {...describedBy('new-variant-size', errors.sizeId?.message)}
              {...form.register('sizeId')}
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
            id="new-variant-color"
            label="Color (opcional)"
            error={errors.color?.message}
            className="min-w-32 flex-1"
          >
            <input
              autoComplete="off"
              className={inputClass}
              {...describedBy('new-variant-color', errors.color?.message)}
              {...form.register('color')}
            />
          </Field>
          <Field
            id="new-variant-stock"
            label="Cantidad"
            error={errors.stock?.message}
            className="w-24"
          >
            <input
              inputMode="numeric"
              autoComplete="off"
              className={inputClass}
              {...describedBy('new-variant-stock', errors.stock?.message)}
              {...form.register('stock')}
            />
          </Field>
          <button type="submit" disabled={add.isPending} className={cn(primaryButton, 'mt-6 py-2')}>
            Agregar
          </button>
        </div>
        {errors.root && (
          <p role="alert" className={errorClass}>
            {errors.root.message}
          </p>
        )}
      </form>
    </section>
  )
}

import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { apiErrorMessage } from '@/shared/api/client'
import {
  settingsKey,
  updateStoreSettings,
  useStoreSettings,
  type StoreSettings,
} from '@/shared/api/settings'
import { ClosedDaysCard } from './ClosedDaysCard'
import { surchargePct, toInput, toNumber } from '@/shared/lib/amount'

const THRESHOLD_MESSAGE = 'Ingresá un número entero de 0 a 100'

// Mismas reglas que el backend (contrato S2 §3.6.2): recargo de 0 a 200 con hasta 2 decimales; mínimo de
// stock entero de 0 a 100.
const schema = z.object({
  defaultCardSurchargePct: surchargePct({ required: 'Ingresá el recargo' }),
  lowStockThreshold: z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, THRESHOLD_MESSAGE)
    .refine((value) => Number(value) <= 100, THRESHOLD_MESSAGE),
})
type FormValues = z.infer<typeof schema>

const input =
  'min-h-11 w-full rounded-xl border border-brand-line bg-white/80 px-3.5 text-base text-brand-ink outline-none placeholder:text-[#8a7463] focus:border-brand focus:ring-3 focus:ring-brand/20'

/** Configuración del local, solo la jefa: recargo por defecto (RF-17) y mínimo de stock (RF-12.1). */
export function SettingsPage() {
  const settings = useStoreSettings()

  return (
    <section className="flex flex-col gap-6">
      <h1 className="page-title">Configuración</h1>
      {settings.isPending && <p className="text-muted">Cargando…</p>}
      {settings.isError && (
        <p
          role="alert"
          className="rounded-xl border border-[rgb(190_90_70/0.35)] bg-[rgb(253_236_232/0.92)] p-3 text-sm font-semibold text-[#8a2f1f]"
        >
          {apiErrorMessage(settings.error)}
        </p>
      )}
      {settings.data && <SettingsForm settings={settings.data} />}
      <ClosedDaysCard />
    </section>
  )
}

function SettingsForm({ settings }: { settings: StoreSettings }) {
  const queryClient = useQueryClient()
  const [notice, setNotice] = useState<string | null>(null)
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toValues(settings),
  })
  const { errors } = form.formState
  const error = errors.defaultCardSurchargePct?.message
  const thresholdError = errors.lowStockThreshold?.message

  const save = useMutation({
    mutationFn: (values: FormValues) =>
      updateStoreSettings({
        defaultCardSurchargePct: toNumber(values.defaultCardSurchargePct),
        lowStockThreshold: Number(values.lowStockThreshold),
      }),
    onSuccess: (saved) => {
      queryClient.setQueryData(settingsKey, saved)
      form.reset(toValues(saved))
      // Las marcas de poco stock del listado dependen del mínimo.
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      setNotice('Configuración guardada.')
    },
    onError: (e) => {
      // VALIDATION_ERROR (puede ser de cualquiera de los dos campos), FORBIDDEN, INTERNAL_ERROR o sin
      // conexión: el mensaje del backend va arriba del botón.
      form.setError('root', { message: apiErrorMessage(e) })
    },
  })

  return (
    <form
      noValidate
      className="flex flex-col gap-3 surface rounded-2xl p-4 sm:p-5"
      onSubmit={form.handleSubmit((values) => {
        setNotice(null)
        save.mutate(values)
      })}
    >
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-brand-line bg-brand-soft/90 p-3 text-brand-ink text-sm"
        >
          {notice}
        </p>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor="default-surcharge" className="text-sm text-muted">
          Recargo de tarjeta por defecto (%)
        </label>
        <input
          id="default-surcharge"
          inputMode="decimal"
          autoComplete="off"
          className={`${input} max-w-40`}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'default-surcharge-error' : 'default-surcharge-hint'}
          {...form.register('defaultCardSurchargePct')}
        />
        {error ? (
          <p id="default-surcharge-error" role="alert" className="text-sm text-red-700">
            {error}
          </p>
        ) : (
          <p id="default-surcharge-hint" className="text-xs text-muted">
            Se usa en las próximas prendas que cargues. Las que ya están no cambian.
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="low-stock-threshold" className="text-sm text-muted">
          Mínimo de stock (unidades)
        </label>
        <input
          id="low-stock-threshold"
          inputMode="numeric"
          autoComplete="off"
          className={`${input} max-w-40`}
          aria-invalid={thresholdError ? true : undefined}
          aria-describedby={
            thresholdError ? 'low-stock-threshold-error' : 'low-stock-threshold-hint'
          }
          {...form.register('lowStockThreshold')}
        />
        {thresholdError ? (
          <p id="low-stock-threshold-error" role="alert" className="text-sm text-red-700">
            {thresholdError}
          </p>
        ) : (
          <p id="low-stock-threshold-hint" className="text-xs text-muted">
            Un talle con esta cantidad o menos se marca como poco stock. Con 0, solo se marcan los
            agotados.
          </p>
        )}
      </div>
      {errors.root && (
        <p role="alert" className="text-sm text-red-700">
          {errors.root.message}
        </p>
      )}
      <button
        type="submit"
        disabled={save.isPending}
        className="self-start bg-gold min-h-11 rounded-full px-5 py-2.5 font-semibold text-white hover:brightness-105 disabled:opacity-50"
      >
        {save.isPending ? 'Guardando…' : 'Guardar'}
      </button>
    </form>
  )
}

function toValues(settings: StoreSettings): FormValues {
  return {
    defaultCardSurchargePct: toInput(settings.defaultCardSurchargePct),
    lowStockThreshold: String(settings.lowStockThreshold),
  }
}

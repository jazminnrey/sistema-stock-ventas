import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { apiErrorCode, apiErrorMessage } from '@/shared/api/client'
import {
  settingsKey,
  updateStoreSettings,
  useStoreSettings,
  type StoreSettings,
} from '@/shared/api/settings'
import { surchargePct, toInput, toNumber } from '@/shared/lib/amount'

// Mismas reglas que el backend (contrato S2 §3.6.2): de 0 a 200, hasta 2 decimales.
const schema = z.object({
  defaultCardSurchargePct: surchargePct({ required: 'Ingresá el recargo' }),
})
type FormValues = z.infer<typeof schema>

const input = 'w-full rounded-lg border border-brand-soft bg-white px-3 py-2 text-base'

/** Configuración del local (RF-17), solo la jefa. El mínimo de stock (RF-12.1) se suma con HU-06. */
export function SettingsPage() {
  const settings = useStoreSettings()

  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-brand-dark">Configuración</h1>
      {settings.isPending && <p className="text-muted">Cargando…</p>}
      {settings.isError && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {apiErrorMessage(settings.error)}
        </p>
      )}
      {settings.data && <SettingsForm settings={settings.data} />}
    </section>
  )
}

function SettingsForm({ settings }: { settings: StoreSettings }) {
  const queryClient = useQueryClient()
  const [notice, setNotice] = useState<string | null>(null)
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { defaultCardSurchargePct: toInput(settings.defaultCardSurchargePct) },
  })
  const { errors } = form.formState
  const error = errors.defaultCardSurchargePct?.message

  const save = useMutation({
    mutationFn: (values: FormValues) =>
      updateStoreSettings({ defaultCardSurchargePct: toNumber(values.defaultCardSurchargePct) }),
    onSuccess: (saved) => {
      queryClient.setQueryData(settingsKey, saved)
      form.reset({ defaultCardSurchargePct: toInput(saved.defaultCardSurchargePct) })
      setNotice('Configuración guardada.')
    },
    onError: (e) => {
      const message = apiErrorMessage(e)
      if (apiErrorCode(e) === 'VALIDATION_ERROR') {
        form.setError('defaultCardSurchargePct', { message })
      } else {
        // FORBIDDEN, INTERNAL_ERROR o sin conexión.
        form.setError('root', { message })
      }
    },
  })

  return (
    <form
      noValidate
      className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm"
      onSubmit={form.handleSubmit((values) => {
        setNotice(null)
        save.mutate(values)
      })}
    >
      {notice && (
        <p role="status" className="rounded-lg bg-brand-soft p-3 text-sm text-brand-ink">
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
      {errors.root && (
        <p role="alert" className="text-sm text-red-700">
          {errors.root.message}
        </p>
      )}
      <button
        type="submit"
        disabled={save.isPending}
        className="self-start rounded-xl bg-gold px-4 py-3 font-semibold text-brand-ink shadow-sm hover:brightness-95 disabled:opacity-60"
      >
        {save.isPending ? 'Guardando…' : 'Guardar'}
      </button>
    </form>
  )
}

import { PasswordInput } from '@/shared/components/PasswordInput'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { api, apiErrorCode, apiErrorMessage } from '@/shared/api/client'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'
import type { UserRow } from './types'

// Mismas reglas que el backend (contrato §3.3.2 y §3.3.3): de 8 a 72 caracteres.
const schema = z.object({
  password: z
    .string()
    .min(8, 'La contraseña tiene que tener al menos 8 caracteres')
    .max(72, 'La contraseña puede tener hasta 72 caracteres'),
})
type FormValues = z.infer<typeof schema>

const input =
  'min-h-11 w-full rounded-xl border border-brand-line bg-white/80 px-3.5 text-base text-brand-ink outline-none placeholder:text-[#8a7463] focus:border-brand focus:ring-3 focus:ring-brand/20'

interface Props {
  user: UserRow
  onClose: () => void
  /** La contraseña se cambió: el backend cerró las sesiones de la usuaria (RF-02). */
  onChanged: (user: UserRow) => void
  /** La usuaria ya no existe (USER_NOT_FOUND): se cierra el diálogo y se avisa arriba. */
  onUserGone: (message: string) => void
}

/** RF-02: la jefa cambia la contraseña de una usuaria. */
export function ChangePasswordDialog({ user, onClose, onChanged, onUserGone }: Props) {
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { password: '' },
  })
  const { errors } = form.formState

  const change = useMutation({
    mutationFn: ({ password }: FormValues) => api.patch(`/users/${user.id}`, { password }),
    onSuccess: () => onChanged(user),
    onError: (error) => {
      const message = apiErrorMessage(error)
      switch (apiErrorCode(error)) {
        case 'VALIDATION_ERROR':
          form.setError('password', { message })
          break
        case 'USER_NOT_FOUND':
          onUserGone(message)
          break
        default:
          // FORBIDDEN, INTERNAL_ERROR o sin conexión: queda abierto para reintentar.
          form.setError('root', { message })
      }
    },
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cambiar contraseña de {user.name}</DialogTitle>
          <DialogDescription>
            Se va a cerrar su sesión y va a tener que ingresar con la nueva.
          </DialogDescription>
        </DialogHeader>

        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={form.handleSubmit((values) => change.mutate(values))}
        >
          <label className="flex flex-col gap-1">
            <span className="text-sm text-muted">Nueva contraseña</span>
            <PasswordInput
              autoComplete="new-password"
              autoFocus
              aria-invalid={errors.password ? true : undefined}
              aria-describedby={errors.password ? 'new-password-error' : undefined}
              className={input}
              {...form.register('password')}
            />
          </label>
          {errors.password && (
            <p id="new-password-error" role="alert" className="-mt-2 text-sm text-red-700">
              {errors.password.message}
            </p>
          )}
          {errors.root && (
            <p
              role="alert"
              className="rounded-xl border border-[rgb(190_90_70/0.35)] bg-[rgb(253_236_232/0.92)] p-3 text-sm font-semibold text-[#8a2f1f]"
            >
              {errors.root.message}
            </p>
          )}

          <DialogFooter>
            <DialogClose asChild>
              <button
                type="button"
                className="rounded-xl px-4 py-3 font-semibold text-brand-ink hover:bg-brand-soft"
              >
                Cancelar
              </button>
            </DialogClose>
            <button
              type="submit"
              disabled={change.isPending}
              className="bg-gold min-h-11 rounded-full px-5 py-2.5 font-semibold text-white hover:brightness-105 disabled:opacity-50"
            >
              {change.isPending ? 'Guardando…' : 'Guardar'}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

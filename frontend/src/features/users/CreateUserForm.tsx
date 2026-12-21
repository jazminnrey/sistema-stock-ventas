import { PasswordInput } from '@/shared/components/PasswordInput'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { api, apiErrorCode, apiErrorMessage } from '@/shared/api/client'

// Mismas reglas y mensajes que el backend (contrato §3.3.2).
const schema = z.object({
  name: z.string().min(1, 'Ingresá el nombre').max(80, 'El nombre puede tener hasta 80 caracteres'),
  // Se manda en minúsculas y sin espacios en los bordes, como antes.
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9._]{3,30}$/,
      'El usuario va en minúsculas, de 3 a 30 letras, números, punto o guion bajo',
    ),
  password: z
    .string()
    .min(8, 'La contraseña tiene que tener al menos 8 caracteres')
    .max(72, 'La contraseña puede tener hasta 72 caracteres'),
  role: z.enum(['OWNER', 'EMPLOYEE']),
})
type FormInput = z.input<typeof schema>
type FormValues = z.output<typeof schema>

const input =
  'min-h-11 w-full rounded-xl border border-brand-line bg-white/80 px-3.5 text-base text-brand-ink outline-none placeholder:text-[#8a7463] focus:border-brand focus:ring-3 focus:ring-brand/20'
const fieldError = 'text-sm text-red-700'

interface Props {
  /** La usuaria se creó: hay que recargar la lista. */
  onCreated: () => void
  /** Error que no es de un campo (FORBIDDEN, INTERNAL_ERROR, sin conexión): va al aviso de arriba. */
  onError: (message: string) => void
  /** Se empezó a mandar: la pantalla limpia sus avisos. */
  onSubmitStart: () => void
}

/** RF-01: la jefa da de alta a una usuaria. */
export function CreateUserForm({ onCreated, onError, onSubmitStart }: Props) {
  const form = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', username: '', password: '', role: 'EMPLOYEE' },
  })
  const { errors } = form.formState

  const create = useMutation({
    mutationFn: (body: FormValues) => api.post('/users', body),
    onSuccess: () => {
      form.reset()
      onCreated()
    },
    onError: (error) => {
      const message = apiErrorMessage(error)
      switch (apiErrorCode(error)) {
        case 'USERNAME_TAKEN':
          form.setError('username', { message })
          break
        case 'VALIDATION_ERROR':
          form.setError('root', { message })
          break
        default:
          onError(message)
      }
    },
  })

  /** Props de accesibilidad de un campo con su error debajo. */
  function described(field: keyof FormInput) {
    const hasError = Boolean(errors[field])
    return {
      'aria-invalid': hasError ? true : undefined,
      'aria-describedby': hasError ? `create-${field}-error` : undefined,
    }
  }

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => {
        onSubmitStart()
        create.mutate(values)
      })}
      className="flex flex-col gap-3 surface rounded-2xl p-4 sm:p-5"
    >
      <h2 className="font-semibold text-brand-ink">Nuevo usuario</h2>

      <label className="flex flex-col gap-1">
        <span className="text-sm text-muted">Nombre</span>
        <input
          placeholder="Nombre"
          autoComplete="off"
          className={input}
          {...described('name')}
          {...form.register('name')}
        />
      </label>
      {errors.name && (
        <p id="create-name-error" role="alert" className={fieldError}>
          {errors.name.message}
        </p>
      )}

      <label className="flex flex-col gap-1">
        <span className="text-sm text-muted">Usuario</span>
        <input
          placeholder="Usuario (ej.: zoe)"
          autoCapitalize="none"
          autoComplete="off"
          className={input}
          {...described('username')}
          {...form.register('username')}
        />
      </label>
      {errors.username && (
        <p id="create-username-error" role="alert" className={fieldError}>
          {errors.username.message}
        </p>
      )}

      <label className="flex flex-col gap-1">
        <span className="text-sm text-muted">Contraseña</span>
        <PasswordInput
          placeholder="Contraseña (mínimo 8)"
          autoComplete="new-password"
          className={input}
          {...described('password')}
          {...form.register('password')}
        />
      </label>
      {errors.password && (
        <p id="create-password-error" role="alert" className={fieldError}>
          {errors.password.message}
        </p>
      )}

      <label className="flex flex-col gap-1">
        <span className="text-sm text-muted">Rol</span>
        <select className={input} {...form.register('role')}>
          <option value="EMPLOYEE">Empleada</option>
          <option value="OWNER">Jefa</option>
        </select>
      </label>

      {errors.root && (
        <p role="alert" className={fieldError}>
          {errors.root.message}
        </p>
      )}
      <button
        type="submit"
        disabled={create.isPending}
        className="bg-gold min-h-11 rounded-full px-5 py-2.5 font-semibold text-white hover:brightness-105 disabled:opacity-50"
      >
        Crear usuario
      </button>
    </form>
  )
}

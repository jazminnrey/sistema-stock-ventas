import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { apiErrorCode, apiErrorMessage } from '@/shared/api/client'
import { useCategories } from '@/shared/api/catalog'
import { createCategory } from './api'
import { Field } from './Field'
import { describedBy, errorClass, ghostButton, inputClass, primaryButton } from './styles'

const NEW = 'new'

interface Props {
  value: string
  onChange: (categoryId: string) => void
  error?: string
}

/**
 * Selector de categoría con "+ Nueva categoría" al final (RF-07.1 y RF-07.2, decisión #2).
 * La categoría nueva queda elegida.
 */
export function CategorySelect({ value, onChange, error }: Props) {
  const categories = useCategories()
  const queryClient = useQueryClient()
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)

  const create = useMutation({
    mutationFn: createCategory,
    onSuccess: async (category) => {
      await queryClient.invalidateQueries({ queryKey: ['categories'] })
      onChange(String(category.id))
      setCreating(false)
      setName('')
    },
    onError: (e) => {
      // CATEGORY_NAME_TAKEN, VALIDATION_ERROR, FORBIDDEN…: el mensaje del backend, al lado del campo.
      setNameError(apiErrorMessage(e))
      if (apiErrorCode(e) === 'CATEGORY_NAME_TAKEN') {
        void queryClient.invalidateQueries({ queryKey: ['categories'] })
      }
    },
  })

  // Mismas reglas que el backend (§3.2.2): de 1 a 40, sin contar los espacios de los bordes.
  function submit() {
    const trimmed = name.trim()
    if (!trimmed) return setNameError('Ingresá el nombre')
    if (trimmed.length > 40) return setNameError('El nombre puede tener hasta 40 caracteres')
    setNameError(null)
    create.mutate(trimmed)
  }

  function cancel() {
    setCreating(false)
    setName('')
    setNameError(null)
  }

  return (
    <div className="flex flex-col gap-2">
      <Field id="product-category" label="Categoría" error={creating ? undefined : error}>
        <select
          className={inputClass}
          value={creating ? NEW : value}
          disabled={categories.isPending}
          onChange={(e) => {
            if (e.target.value === NEW) {
              setCreating(true)
            } else {
              cancel()
              onChange(e.target.value)
            }
          }}
          {...describedBy('product-category', creating ? undefined : error)}
        >
          <option value="">{categories.isPending ? 'Cargando…' : 'Elegí una categoría'}</option>
          {categories.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
          <option value={NEW}>+ Nueva categoría</option>
        </select>
      </Field>
      {categories.isError && <p className={errorClass}>{apiErrorMessage(categories.error)}</p>}

      {creating && (
        <div className="flex flex-col gap-2 rounded-xl bg-brand-soft/50 p-3">
          <Field
            id="new-category-name"
            label="Nombre de la categoría"
            error={nameError ?? undefined}
          >
            <input
              autoFocus
              autoComplete="off"
              className={inputClass}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                // Enter crea la categoría, no manda el formulario de la prenda.
                if (e.key === 'Enter') {
                  e.preventDefault()
                  submit()
                }
              }}
              {...describedBy('new-category-name', nameError ?? undefined)}
            />
          </Field>
          <div className="flex gap-2">
            <button
              type="button"
              className={primaryButton}
              disabled={create.isPending}
              onClick={submit}
            >
              Crear
            </button>
            <button type="button" className={ghostButton} onClick={cancel}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

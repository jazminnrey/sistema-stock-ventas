import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { apiErrorCode, apiErrorMessage } from '@/shared/api/client'
import { suppliersKey, useSuppliers } from '@/shared/api/catalog'
import { createSupplier } from './api'
import { Field } from './Field'
import { describedBy, errorClass, ghostButton, inputClass, primaryButton } from './styles'

const NEW = 'new'

interface Props {
  /** "" = sin proveedor. */
  value: string
  onChange: (supplierId: string) => void
  error?: string
}

/**
 * Selector de proveedor (HU-29, contrato S4 §3.10): opcional, con "Sin proveedor" primero y
 * "+ Nuevo proveedor" al final, igual que el de categoría (decisión de jazmin). El nuevo queda elegido.
 */
export function SupplierSelect({ value, onChange, error }: Props) {
  const suppliers = useSuppliers()
  const queryClient = useQueryClient()
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)

  const create = useMutation({
    mutationFn: createSupplier,
    onSuccess: async (supplier) => {
      await queryClient.invalidateQueries({ queryKey: suppliersKey })
      onChange(String(supplier.id))
      setCreating(false)
      setName('')
    },
    onError: (e) => {
      // SUPPLIER_NAME_TAKEN, VALIDATION_ERROR, FORBIDDEN…: el mensaje del backend, al lado del campo.
      setNameError(apiErrorMessage(e))
      if (apiErrorCode(e) === 'SUPPLIER_NAME_TAKEN') {
        void queryClient.invalidateQueries({ queryKey: suppliersKey })
      }
    },
  })

  // Mismas reglas que el backend (§3.10.1): de 1 a 60, sin los espacios de los bordes y con los del
  // medio de a uno.
  function submit() {
    const normalized = name.trim().replace(/\s+/g, ' ')
    if (!normalized) return setNameError('Ingresá el nombre')
    if (normalized.length > 60) return setNameError('El nombre puede tener hasta 60 caracteres')
    setNameError(null)
    create.mutate(normalized)
  }

  function cancel() {
    setCreating(false)
    setName('')
    setNameError(null)
  }

  return (
    <div className="flex flex-col gap-2">
      <Field id="product-supplier" label="Proveedor" error={creating ? undefined : error}>
        <select
          className={inputClass}
          value={creating ? NEW : value}
          disabled={suppliers.isPending}
          onChange={(e) => {
            if (e.target.value === NEW) {
              setCreating(true)
            } else {
              cancel()
              onChange(e.target.value)
            }
          }}
          {...describedBy('product-supplier', creating ? undefined : error)}
        >
          <option value="">{suppliers.isPending ? 'Cargando…' : 'Sin proveedor'}</option>
          {suppliers.data?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
          <option value={NEW}>+ Nuevo proveedor</option>
        </select>
      </Field>
      {suppliers.isError && <p className={errorClass}>{apiErrorMessage(suppliers.error)}</p>}

      {creating && (
        <div className="flex flex-col gap-2 rounded-xl bg-brand-soft/50 p-3">
          <Field id="new-supplier-name" label="Nombre del proveedor" error={nameError ?? undefined}>
            <input
              autoFocus
              autoComplete="off"
              className={inputClass}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                // Enter crea el proveedor, no manda el formulario de la prenda.
                if (e.key === 'Enter') {
                  e.preventDefault()
                  submit()
                }
              }}
              {...describedBy('new-supplier-name', nameError ?? undefined)}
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

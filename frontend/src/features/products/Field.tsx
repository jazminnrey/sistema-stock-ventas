import type { ReactNode } from 'react'
import { cn } from '@/shared/lib/utils'
import { errorClass } from './styles'

interface Props {
  /** El mismo `id` que el input, para el label y el error. */
  id: string
  label: string
  error?: string
  hint?: string
  className?: string
  children: ReactNode
}

/** Un campo: label arriba, el input, y debajo la ayuda o el error. */
export function Field({ id, label, error, hint, className, children }: Props) {
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={id} className="text-sm text-muted">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className={errorClass}>
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-muted">{hint}</p>
      )}
    </div>
  )
}

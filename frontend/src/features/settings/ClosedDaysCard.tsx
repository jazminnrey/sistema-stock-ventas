import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { api, apiErrorMessage } from '@/shared/api/client'
import { formatDay, todayInArgentina } from '@/shared/lib/format'
import { alertClass, card, field, primaryButton } from '@/shared/lib/styles'
import { cn } from '@/shared/lib/utils'

/** Contrato S5 §2. */
interface ClosedDay {
  /** aaaa-mm-dd. */
  date: string
  name: string
}

/** Primer año que acepta la API (§3.1). */
const FIRST_YEAR = 2026
const labelText = 'text-sm font-semibold text-brand-ink'

/** Feriados con el local cerrado (HU-26; contrato S5 §3.1), solo la jefa: no cuentan para el plazo de cambio. */
export function ClosedDaysCard() {
  const queryClient = useQueryClient()
  const thisYear = Number(todayInArgentina().slice(0, 4))
  const [year, setYear] = useState(thisYear)
  const [date, setDate] = useState('')
  const [name, setName] = useState('')

  const days = useQuery({
    queryKey: ['closed-days', year],
    queryFn: async () => (await api.get<ClosedDay[]>('/closed-days', { params: { year } })).data,
  })
  // Cambian el plazo de las compras que se buscan en Cambios.
  const onSettled = () => {
    void queryClient.invalidateQueries({ queryKey: ['closed-days'] })
    void queryClient.invalidateQueries({ queryKey: ['exchanges'] })
  }
  const add = useMutation({
    mutationFn: async (day: ClosedDay) => (await api.post<ClosedDay>('/closed-days', day)).data,
    onSuccess: (day) => {
      setDate('')
      setName('')
      setYear(Number(day.date.slice(0, 4)))
    },
    onSettled,
  })
  const remove = useMutation({
    mutationFn: (day: string) => api.delete(`/closed-days/${day}`),
    onSettled,
  })
  const error = add.error ?? remove.error

  function submit(e: FormEvent) {
    e.preventDefault()
    remove.reset()
    add.mutate({ date, name: name.trim() })
  }

  // Desde 2026 hasta el año que viene, y el que se esté viendo.
  const years = [
    ...new Set([
      ...Array.from({ length: thisYear + 2 - FIRST_YEAR }, (_, i) => FIRST_YEAR + i),
      year,
    ]),
  ].sort()

  return (
    <div className={cn(card, 'flex flex-col gap-4')}>
      <div>
        <h2 className="font-serif text-[19px] font-semibold text-brand-ink">
          Feriados con el local cerrado
        </h2>
        <p className="mt-1 text-sm text-muted">
          No cuentan en los 10 días hábiles para cambiar una prenda. Los domingos ya no cuentan.
        </p>
      </div>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2.5">
        <label className="flex flex-[1_1_150px] flex-col gap-1">
          <span className={labelText}>Fecha</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={field}
          />
        </label>
        <label className="flex flex-[2_1_180px] flex-col gap-1">
          <span className={labelText}>Nombre</span>
          <input
            maxLength={60}
            placeholder="Ej.: Navidad"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={field}
          />
        </label>
        <button
          type="submit"
          disabled={!date || !name.trim() || add.isPending}
          className={primaryButton}
        >
          {add.isPending ? 'Guardando…' : 'Agregar'}
        </button>
      </form>
      {error && (
        <p role="alert" className={alertClass}>
          {apiErrorMessage(error)}
        </p>
      )}
      <label className="flex max-w-40 flex-col gap-1">
        <span className={labelText}>Año</span>
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} className={field}>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </label>
      {days.isPending && <p className="text-muted">Cargando…</p>}
      {days.isError && (
        <p role="alert" className={alertClass}>
          {apiErrorMessage(days.error)}
        </p>
      )}
      {days.data &&
        (days.data.length === 0 ? (
          <p className="text-muted">No hay feriados cargados en {year}.</p>
        ) : (
          <ul className="divide-y divide-brand-line/60">
            {days.data.map((day) => (
              <li key={day.date} className="flex items-center justify-between gap-3 py-1.5">
                <span className="text-brand-ink">
                  {formatDay(day.date)} · {day.name}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    add.reset()
                    remove.mutate(day.date)
                  }}
                  disabled={remove.isPending}
                  aria-label={`Quitar ${day.name}, ${formatDay(day.date)}`}
                  className="min-h-11 shrink-0 rounded-xl px-3 font-semibold text-brand-dark hover:bg-brand-soft"
                >
                  Quitar
                </button>
              </li>
            ))}
          </ul>
        ))}
    </div>
  )
}

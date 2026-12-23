import { useEffect, useState } from 'react'

/** El valor, recién cuando pasaron 300 ms sin cambios: para no buscar en cada letra. */
export function useDebounced(value: string) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), 300)
    return () => clearTimeout(timer)
  }, [value])
  return settled
}

import { useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router'

const GIVE_UP_MS = 3000
const positions = new Map<string, number>()

/**
 * Al abrir una pantalla se empieza desde arriba (HU-15). Al volver, queda a la altura en que estaba (pedido de
 * jazmin, 23/12/2026). Los filtros cambian la URL con `replace` y no mueven la pantalla.
 */
export function useScrollMemory() {
  const { key, pathname } = useLocation()
  const type = useNavigationType()
  const lastPath = useRef('')

  useLayoutEffect(() => {
    const samePath = lastPath.current === pathname
    lastPath.current = pathname
    if (type === 'REPLACE' && samePath) return
    const target = type === 'POP' ? (positions.get(key) ?? 0) : 0
    window.scrollTo(0, target)
    if (target === 0) return
    // La lista puede tardar en llegar: se reintenta cuando crece, salvo que ella ya esté moviendo la pantalla.
    const observer = new ResizeObserver(() => {
      window.scrollTo(0, target)
      if (Math.abs(window.scrollY - target) < 2) stop()
    })
    const timer = setTimeout(stop, GIVE_UP_MS)
    function stop() {
      observer.disconnect()
      clearTimeout(timer)
      window.removeEventListener('wheel', stop)
      window.removeEventListener('touchstart', stop)
    }
    observer.observe(document.body)
    window.addEventListener('wheel', stop, { passive: true })
    window.addEventListener('touchstart', stop, { passive: true })
    return stop
  }, [key, type, pathname])

  useLayoutEffect(() => {
    const save = () => positions.set(key, window.scrollY)
    // Un filtro cambia la clave sin mover la pantalla: hay que anotar la altura igual.
    if (type !== 'POP') save()
    window.addEventListener('scroll', save, { passive: true })
    return () => window.removeEventListener('scroll', save)
  }, [key, type])
}

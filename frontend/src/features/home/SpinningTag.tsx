import { useEffect, useRef, useState, type CSSProperties } from 'react'
import logoName from '@/shared/assets/logo-nombre.webp'
import { cn } from '@/shared/lib/utils'
import './tag.css'

/** Capas de cartón que forman el canto de la etiqueta (7 px). */
const PLIES = [-3, -2, -1, 0, 1, 2, 3]

function Face({ side }: { side: 'front' | 'back' }) {
  return (
    <div className={cn('tag-face', side)}>
      <span className="tag-hole" />
      <span className="tag-logo" />
      <span className="tag-sub">Indumentaria femenina</span>
    </div>
  )
}

/**
 * La etiqueta de ropa del local que gira (dirección 08). Con movimiento reducido arranca quieta; el botón
 * la pausa o la vuelve a girar; fuera de la vista se detiene sola.
 */
export function SpinningTag() {
  const stage = useRef<HTMLDivElement>(null)
  const [running, setRunning] = useState(
    () => !matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const el = stage.current
    if (!el) return
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <div
      ref={stage}
      className={cn('tagstage', !running && 'spin-paused', !visible && 'offscreen')}
      style={{ '--logo': `url(${logoName})` } as CSSProperties}
    >
      <p className="sr-only">Chicas Bonitas</p>
      <div className="tag-cord" aria-hidden="true">
        <i />
        <i />
      </div>
      <div className="tag-spinner" aria-hidden="true">
        {PLIES.map((z) => (
          <i key={z} className="tag-ply" style={{ '--z': `${z}px` } as CSSProperties} />
        ))}
        <Face side="front" />
        <Face side="back" />
        <span className="tag-loop a" />
        <span className="tag-loop b" />
      </div>
      <span className="tag-ground" aria-hidden="true" />
      <button
        type="button"
        className="spin-toggle"
        aria-pressed={!running}
        onClick={() => setRunning(!running)}
      >
        {running ? 'Pausar giro' : 'Reanudar giro'}
      </button>
    </div>
  )
}

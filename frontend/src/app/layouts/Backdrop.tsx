import { useEffect, useRef } from 'react'
import boutique from '@/shared/assets/fondo-boutique.webp'
import boutiqueSmall from '@/shared/assets/fondo-boutique-chico.webp'
import { cn } from '@/shared/lib/utils'

/**
 * Fondo de toda la app: la foto conceptual del local (dirección 10). En el inicio se ve nítida; en los
 * apartados, desenfocada pareja detrás del vidrio (con una versión chica, porque igual va borrosa). Sin
 * tintes ni capa gris. En la compu se mueve apenas con el mouse; con movimiento reducido, quieta.
 *
 * La foto es una imagen conceptual que mandó jazmin: reemplazarla por una del local real cuando la haya.
 */
export function Backdrop({ sharp }: { sharp: boolean }) {
  const img = useRef<HTMLImageElement>(null)

  useEffect(() => {
    const el = img.current
    const canHover = matchMedia('(hover: hover) and (min-width: 768px)').matches
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!el || !canHover || still) return
    let frame = 0
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const x = -(e.clientX / innerWidth - 0.5) * (sharp ? 10 : 12)
        const y = -(e.clientY / innerHeight - 0.5) * (sharp ? 6 : 8)
        el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`
      })
    }
    addEventListener('pointermove', onMove)
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('pointermove', onMove)
    }
  }, [sharp])

  return (
    <div aria-hidden="true" className="fixed inset-0 -z-10 overflow-hidden bg-[#efe2d2]">
      <img
        ref={img}
        src={sharp ? boutique : boutiqueSmall}
        alt=""
        className={cn(
          'absolute inset-0 size-full object-cover object-[35%_50%] transition-[translate] duration-500 ease-(--ease-glass) md:object-center',
          sharp ? 'scale-[1.03]' : 'scale-[1.08] blur-[24px] saturate-[.82]',
        )}
      />
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import logoUrl from '@/shared/assets/logo.webp'
import paperUrl from '@/shared/assets/papel-logo.webp'
import backUrl from './assets/cartel-atras.webp'
import { SignFallback } from './SignFallback'

/**
 * Cartel del local en 3D (three.js): una placa con espesor y marco dorado, colgada de una cadenita, que gira
 * despacio. Adelante el logo sobre el papel; atrás, fotos del local (`assets/cartel-atras.webp`, por ahora
 * dibujos: se cambia esa imagen cuando estén las fotos). Se puede girar arrastrando y con el botón.
 *
 * Va en su propio archivo porque se carga aparte (React.lazy en HomePage): three.js pesa y las otras pantallas
 * no lo necesitan. Si el celular no tiene WebGL, se muestra el logo plano (`fallback`).
 */
export default function StoreSign3D() {
  const stageRef = useRef<HTMLDivElement>(null)
  const flipRef = useRef<() => void>(() => {})
  // Se mira una sola vez si el navegador tiene WebGL; si no, va el cartel plano.
  const [failed] = useState(() => !hasWebGL())

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      return
    }
    let disposed = false
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    stage.prepend(renderer.domElement)
    renderer.domElement.setAttribute('aria-hidden', 'true')
    renderer.domElement.className = 'absolute inset-0 size-full'

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100)
    camera.position.set(0, 0.2, 10.5)

    // Reflejos para que el dorado brille: un "cuarto" ámbar con tres ventanas de luz.
    const envScene = new THREE.Scene()
    envScene.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(20, 32, 16),
        new THREE.MeshBasicMaterial({ color: 0xb3a58c, side: THREE.BackSide }),
      ),
    )
    for (const [x, y, z, w, h] of [
      [-8, 6, 8, 10, 6],
      [9, 2, 6, 6, 10],
      [0, -10, 0, 30, 2],
    ]) {
      const light = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
      )
      light.position.set(x, y, z)
      light.lookAt(0, 0, 0)
      envScene.add(light)
    }
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envMap = pmrem.fromScene(envScene, 0.04).texture
    scene.environment = envMap

    // Medidas del cartel (proporción de la imagen de atrás, 1024 × 820).
    const W = 1024
    const H = 820
    const sw = 4
    const sh = (sw * H) / W
    const depth = 0.16

    const gold = new THREE.MeshStandardMaterial({ color: 0xe6c77e, metalness: 1, roughness: 0.3 })
    const goldDark = new THREE.MeshStandardMaterial({
      color: 0xb8913b,
      metalness: 1,
      roughness: 0.38,
    })
    // Las caras van con su color real (con luz se queman) y se oscurecen un poco de canto.
    const faceFront = new THREE.MeshBasicMaterial()
    const faceBack = new THREE.MeshBasicMaterial()

    const sign = new THREE.Group()
    sign.add(
      new THREE.Mesh(new THREE.BoxGeometry(sw, sh, depth), [
        goldDark,
        goldDark,
        goldDark,
        goldDark,
        faceFront,
        faceBack,
      ]),
    )
    const bar = (w: number, h: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.07), gold)
      m.position.set(x, y, z)
      sign.add(m)
    }
    for (const z of [depth / 2 + 0.03, -depth / 2 - 0.03]) {
      const t = 0.1
      bar(sw + t, t, 0, sh / 2, z)
      bar(sw + t, t, 0, -sh / 2, z)
      bar(t, sh, -sw / 2, 0, z)
      bar(t, sh, sw / 2, 0, z)
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.035, 12, 28), gold)
    ring.position.set(0, sh / 2 + 0.1, 0)
    sign.add(ring)

    // Barra de pared, gancho y cadenita (la cadenita gira con el cartel).
    const rodY = sh / 2 + 1.05
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, sw + 1, 24), gold)
    rod.rotation.z = Math.PI / 2
    rod.position.y = rodY
    scene.add(rod)
    for (const s of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 12), gold)
      cap.position.set((s * (sw + 1)) / 2, rodY, 0)
      scene.add(cap)
    }
    const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 20), gold)
    hook.position.set(0, rodY - 0.02, 0)
    scene.add(hook)
    const chain = new THREE.Group()
    for (let i = 0; i < 8; i++) {
      const link = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 8, 16), goldDark)
      link.position.y = -i * 0.12
      link.rotation.y = i % 2 ? Math.PI / 2 : 0
      chain.add(link)
    }
    chain.position.set(0, rodY - 0.04, 0)
    scene.add(chain)
    const hang = new THREE.Group()
    hang.add(sign)
    sign.position.y = -0.05
    scene.add(hang)

    scene.add(new THREE.HemisphereLight(0xfff4e0, 0xc9a24a, 1.6))
    const key = new THREE.DirectionalLight(0xffffff, 2.2)
    key.position.set(-4, 5, 6)
    scene.add(key)

    // Sombra suave en el piso.
    const shadowCanvas = document.createElement('canvas')
    shadowCanvas.width = shadowCanvas.height = 128
    const sg = shadowCanvas.getContext('2d')!
    const grd = sg.createRadialGradient(64, 64, 0, 64, 64, 64)
    grd.addColorStop(0, 'rgba(74,59,42,.35)')
    grd.addColorStop(1, 'rgba(74,59,42,0)')
    sg.fillStyle = grd
    sg.fillRect(0, 0, 128, 128)
    const shadowTex = new THREE.CanvasTexture(shadowCanvas)
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(5, 1.1),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    )
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = -sh / 2 - 1.1
    scene.add(shadow)

    // Texturas: adelante el papel + el logo (dibujados en un canvas), atrás la imagen de fotos.
    const textures: THREE.Texture[] = [shadowTex]
    const load = (src: string) =>
      new Promise<HTMLImageElement>((ok, ko) => {
        const img = new Image()
        img.onload = () => ok(img)
        img.onerror = ko
        img.src = src
      })
    Promise.all([load(paperUrl), load(logoUrl), load(backUrl)])
      .then(([paper, logo, back]) => {
        if (disposed) return
        const canvas = document.createElement('canvas')
        canvas.width = W
        canvas.height = H
        const g = canvas.getContext('2d')!
        g.fillStyle = '#fcebd7'
        g.fillRect(0, 0, W, H)
        const pw = paper.width * (H / paper.height)
        for (let x = 0; x < W; x += pw) g.drawImage(paper, x, 0, pw, H)
        const lw = W * 0.8
        const lh = (lw * logo.height) / logo.width
        g.drawImage(logo, (W - lw) / 2, (H - lh) / 2, lw, lh)
        const front = new THREE.CanvasTexture(canvas)
        const backTex = new THREE.Texture(back)
        backTex.needsUpdate = true
        for (const t of [front, backTex]) {
          t.colorSpace = THREE.SRGBColorSpace
          t.anisotropy = 8
          textures.push(t)
        }
        faceFront.map = front
        faceBack.map = backTex
        faceFront.needsUpdate = faceBack.needsUpdate = true
      })
      .catch(() => {})

    // Movimiento: gira solo despacio, se arrastra con inercia y se hamaca apenas.
    let angle = -0.35
    let vel = 0
    let target: number | null = null
    let drag: { x: number; a: number } | null = null
    const auto = still ? 0 : 0.35
    flipRef.current = () => {
      target = Math.round((angle + Math.PI) / Math.PI) * Math.PI
      vel = 0
    }
    const onDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('button')) return
      drag = { x: e.clientX, a: angle }
      target = null
      stage.setPointerCapture(e.pointerId)
    }
    const onMove = (e: PointerEvent) => {
      if (!drag) return
      const next = drag.a + (e.clientX - drag.x) * 0.012
      vel = (next - angle) * 60
      angle = next
    }
    const onUp = () => {
      drag = null
    }
    stage.addEventListener('pointerdown', onDown)
    stage.addEventListener('pointermove', onMove)
    stage.addEventListener('pointerup', onUp)
    stage.addEventListener('pointercancel', onUp)

    const resize = () => {
      const { width, height } = stage.getBoundingClientRect()
      if (!width || !height) return
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.position.z = width < 500 ? 12.5 : 10.5
      camera.updateProjectionMatrix()
    }
    const resizer = new ResizeObserver(resize)
    resizer.observe(stage)
    resize()

    // Solo se dibuja si se ve: fuera de pantalla o con la pestaña escondida no gasta batería.
    let visible = true
    const watcher = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
    })
    watcher.observe(stage)

    let last = performance.now()
    let raf = 0
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, (t - last) / 1000)
      last = t
      if (!visible || document.hidden) return
      if (!drag) {
        if (target !== null) {
          angle += (target - angle) * Math.min(1, dt * 4)
          if (Math.abs(target - angle) < 0.002) {
            angle = target
            target = null
          }
        } else {
          vel *= Math.pow(0.04, dt)
          angle += (auto + vel) * dt
        }
      }
      sign.rotation.y = angle
      chain.rotation.y = angle
      const c = Math.cos(angle)
      faceFront.color.setScalar(0.72 + 0.28 * Math.max(0, c))
      faceBack.color.setScalar(0.72 + 0.28 * Math.max(0, -c))
      const swing = still ? 0 : Math.sin(t / 900) * 0.025 + vel * 0.01
      hang.rotation.z = swing
      chain.rotation.z = swing
      renderer.render(scene, camera)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      resizer.disconnect()
      watcher.disconnect()
      stage.removeEventListener('pointerdown', onDown)
      stage.removeEventListener('pointermove', onMove)
      stage.removeEventListener('pointerup', onUp)
      stage.removeEventListener('pointercancel', onUp)
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.geometry.dispose()
      })
      for (const m of [gold, goldDark, faceFront, faceBack]) m.dispose()
      for (const t of textures) t.dispose()
      envMap.dispose()
      pmrem.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [])

  if (failed) return <SignFallback />

  return (
    <div
      ref={stageRef}
      className="relative h-[330px] cursor-grab touch-pan-y active:cursor-grabbing md:h-[min(64vh,600px)]"
      role="img"
      aria-label="Cartel del local: adelante el logo, atrás fotos del local. Se puede girar arrastrándolo."
    >
      <button
        type="button"
        onClick={() => flipRef.current()}
        className="absolute bottom-1 left-1/2 -translate-x-1/2 rounded-full border border-brand bg-bg/70 px-4 py-1.5 text-sm text-muted hover:bg-white"
      >
        Dar vuelta el cartel
      </button>
    </div>
  )
}

function hasWebGL() {
  try {
    const canvas = document.createElement('canvas')
    return !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch {
    return false
  }
}

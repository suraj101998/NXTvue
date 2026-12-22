import { useEffect, useRef } from 'react'
import { createNovaScene, type NovaScene } from './novaRobot'

/**
 * Fixed, full-viewport transparent WebGL canvas that sits behind every section of the page.
 * Scroll progress (scrollY / innerHeight) drives the robot from its intro pose to the face close-up.
 */
export default function NovaRobotCanvas() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return

    let nova: NovaScene
    try {
      nova = createNovaScene(canvas)
    } catch {
      canvas.style.display = 'none' // no WebGL: the hero still reads fine without the robot
      return
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const root = document.documentElement
    const start = performance.now()
    let raf = 0

    const frame = () => {
      raf = 0
      nova.render((performance.now() - start) / 1000)
      if (!document.hidden && !reduced) raf = requestAnimationFrame(frame)
    }
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(frame)
    }

    const resize = () => {
      const r = canvas.getBoundingClientRect()
      nova.setSize(Math.round(r.width), Math.round(r.height))
      kick()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    const onScroll = () => {
      nova.setScroll(window.scrollY / Math.max(1, window.innerHeight))
      if (reduced) nova.render((performance.now() - start) / 1000)
      kick()
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()

    const onTheme = () => {
      nova.setTheme(root.classList.contains('dark'))
      kick()
    }
    onTheme()
    const mo = new MutationObserver(onTheme)
    mo.observe(root, { attributes: true, attributeFilter: ['class'] })

    const onMove = (e: PointerEvent) => {
      nova.setPointer((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1)
      kick()
    }
    if (!reduced) window.addEventListener('pointermove', onMove, { passive: true })

    const onVis = () => kick()
    document.addEventListener('visibilitychange', onVis)

    const onLost = (e: Event) => e.preventDefault()
    canvas.addEventListener('webglcontextlost', onLost)

    resize()

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      mo.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('visibilitychange', onVis)
      canvas.removeEventListener('webglcontextlost', onLost)
      nova.dispose()
    }
  }, [])

  return <canvas ref={ref} className="ab-canvas" aria-hidden="true" />
}

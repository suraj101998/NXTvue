import { useEffect } from 'react'
import { useParallax } from '@/hooks/useParallax'
import './chartFx.css'

/**
 * Charts backdrop combining 21st.dev's Background Pattern / Spotlight Grid concept
 * with NXTvue Dashboard's luminous parallax light pools, fine grain, and panel cursor spotlight.
 */
export function ChartBackdrop() {
  const a = useParallax<HTMLDivElement>(-0.04)
  const b = useParallax<HTMLDivElement>(-0.08)
  const c = useParallax<HTMLDivElement>(-0.03)

  useEffect(() => {
    let raf = 0
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        document.documentElement.style.setProperty('--cx-mx', `${e.clientX}px`)
        document.documentElement.style.setProperty('--cx-my', `${e.clientY}px`)
        const card = (e.target as Element | null)?.closest<HTMLElement>('.nxc .pn')
        if (!card) return
        const r = card.getBoundingClientRect()
        card.style.setProperty('--mx', `${e.clientX - r.left}px`)
        card.style.setProperty('--my', `${e.clientY - r.top}px`)
      })
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      window.removeEventListener('pointermove', onMove)
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <div className="cxb" aria-hidden="true">
      <div ref={a} className="cxb-l cxb-a"><i /></div>
      <div ref={b} className="cxb-l cxb-b"><i /></div>
      <div ref={c} className="cxb-l cxb-c"><i /></div>
      <div className="cxb-dots" />
      <div className="cxb-spot" />
      <div className="cxb-vig" />
      <div className="cxb-grain" />
    </div>
  )
}

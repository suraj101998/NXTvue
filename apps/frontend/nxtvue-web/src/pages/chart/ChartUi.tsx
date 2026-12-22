import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Layers, Search, X } from 'lucide-react'

/** Pop-up listing every index a stock belongs to. Portalled to <body>, so it carries its own `.nxc` theme scope. */
export function IndicesModal({
  indices,
  company,
  theme,
  onClose,
}: {
  indices: string[]
  company: string
  theme: string
  onClose: () => void
}) {
  const [q, setQ] = useState('')
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    const close = () => onCloseRef.current()
    const opener = document.activeElement as HTMLElement | null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close()
        return
      }
      if (e.key !== 'Tab' || !dialogRef.current) return
      const f = dialogRef.current.querySelectorAll<HTMLElement>('button, input, [tabindex="0"]')
      if (!f.length) return
      const first = f[0]
      const last = f[f.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      opener?.focus?.()
    }
  }, [])

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase()
    return s ? indices.filter((i) => i.toLowerCase().includes(s)) : indices
  }, [indices, q])

  return createPortal(
    <div
      className="nxc nxc-modal"
      data-theme={theme}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="im-card" role="dialog" aria-modal="true" aria-label={`Indices containing ${company}`} ref={dialogRef}>
        <header className="im-head">
          <span className="im-ic" aria-hidden="true">
            <Layers size={20} />
          </span>
          <div className="im-ttl">
            <h2>
              Part of {indices.length} {indices.length === 1 ? 'index' : 'indices'}
            </h2>
            <p>{company}</p>
          </div>
          <button ref={closeRef} type="button" className="im-x" onClick={onClose} aria-label="Close indices">
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        {indices.length > 12 && (
          <label className="im-find">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filter indices"
              aria-label="Filter indices"
              autoComplete="off"
            />
          </label>
        )}
        <div className="im-body" tabIndex={0} aria-label="Index list">
          {shown.length ? (
            <ul>
              {shown.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          ) : (
            <p className="im-none">No index matches “{q}”.</p>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

/** Unified loading, error-with-retry, and empty state for all Chart page panels. */
export function PanelState({
  loading,
  error,
  what,
  empty,
  onRetry,
  compact = false,
}: {
  loading?: boolean
  error?: string | null
  what: string
  empty?: string
  onRetry?: () => void
  compact?: boolean
}) {
  if (loading) {
    return (
      <div className={`nx-state is-loading${compact ? ' is-compact' : ''}`} role="status" aria-live="polite">
        <span className="nx-pulse" aria-hidden="true" />
        <span>Loading {what}…</span>
      </div>
    )
  }
  if (error) {
    return (
      <div className={`nx-state is-error${compact ? ' is-compact' : ''}`} role="alert">
        <span>
          {what} unavailable: {error}
        </span>
        {onRetry && (
          <button type="button" className="nx-retry" onClick={onRetry}>
            Retry
          </button>
        )}
      </div>
    )
  }
  return (
    <div className={`nx-state is-empty${compact ? ' is-compact' : ''}`} role="status">
      <span>{empty ?? `No ${what} available.`}</span>
    </div>
  )
}

/** Company logo on a white disc; falls back to an initials disc when the image is missing or fails. */
export function CompanyLogo({ src, name }: { src: string | null; name: string }) {
  const [failed, setFailed] = useState<string | null>(null)
  const ok = src && failed !== src
  const initials = name.replace(/[^A-Za-z0-9 ]/g, '').trim().slice(0, 2).toUpperCase() || '·'
  return (
    <span className="co-logo" aria-hidden="true">
      {ok ? <img src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(src)} /> : <b>{initials}</b>}
    </span>
  )
}

/** Mobile-safe horizontal scroll wrapper for data tables. */
export function TableWrap({ children, maxHeight }: { children: ReactNode; maxHeight?: number }) {
  return (
    <div className="tbl-wrap" style={maxHeight ? { maxHeight, overflowY: 'auto' } : undefined}>
      {children}
    </div>
  )
}

let chapterObserver: IntersectionObserver | null = null
const chapterCallbacks = new WeakMap<Element, () => void>()

function getChapterObserver() {
  if (!chapterObserver && typeof IntersectionObserver !== 'undefined') {
    chapterObserver = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue
          chapterCallbacks.get(e.target)?.()
          chapterObserver?.unobserve(e.target)
        }
      },
      { rootMargin: '0px 0px -4% 0px', threshold: 0.04 },
    )
  }
  return chapterObserver
}

/** Lightweight pour-scroll chapter reveal using IntersectionObserver (GPU opacity + translateY). */
export function Chapter({
  id,
  immediate = false,
  className = '',
  children,
}: {
  id?: string
  immediate?: boolean
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLElement>(null)
  const [visible, setVisible] = useState(() => immediate || typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    if (visible) return
    const el = ref.current
    if (!el) return
    const obs = getChapterObserver()
    if (!obs) {
      setVisible(true)
      return
    }
    chapterCallbacks.set(el, () => setVisible(true))
    obs.observe(el)
    return () => {
      obs.unobserve(el)
      chapterCallbacks.delete(el)
    }
  }, [visible])

  return (
    <section id={id} ref={ref} className={`nx-ch ${visible ? 'is-in' : ''} ${className}`.trim()}>
      {children}
    </section>
  )
}

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { clamp, TIMEFRAMES, tradePlan, viewLength, volumeProfile, type Pack, type TF } from './chartMath'
import { LAYER_DEFS, renderChart, type LayerKey, type Layers } from './chartSvg'
import { fmtVol, periodLabel, periodReturn, signed, stampLabel } from './chartFormat'
import {
  Activity,
  AlignJustify,
  ArrowDownRight,
  ArrowUpRight,
  BoxSelect,
  ChartColumn,
  Crosshair,
  Gauge,
  GitMerge,
  Layers as LayersIcon,
  Radar,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Waves,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { CandleIcon, LineIcon } from '@/components/charts/ChartStyleIcons'
import type { ChartStyle } from '@/components/charts/useChartStyle'
import { PanelState, TableWrap } from './ChartUi'

type Css = CSSProperties & Record<`--${string}`, string | number>
const st = (v: Css): CSSProperties => v

const LAYER_ICONS: Record<LayerKey, LucideIcon> = {
  ob: LayersIcon,
  fvg: BoxSelect,
  sr: AlignJustify,
  s20: TrendingUp,
  s50: Activity,
  s200: Radar,
  vol: ChartColumn,
  rsi: Gauge,
  macd: Waves,
}

export interface Snap {
  o: number
  h: number
  l: number
  c: number
  v: number
  pc: number
  hi: number | null
  lo: number | null
  note: string
}

interface Fmt {
  cu: string
  F: (p: number) => string
  loc: string
}

// ─── Header Price Block (Price + Movement Pill, plus Unified Metrics Strip) ───

export function HeroPrice({ s, fmt }: { s: Snap; fmt: Fmt }) {
  const { F, cu } = fmt
  const df = s.c - s.pc
  const up = df >= 0
  const ch = s.pc ? (s.c / s.pc - 1) * 100 : 0
  return (
    <div className="pr">
      <span className="cu">{cu}</span>
      <span>{F(s.c)}</span>
      <span className={`chg ${up ? 'u' : 'd'}`}>
        <span className="chg-val">
          {up ? '▲ +' : '▼ −'}
          {F(Math.abs(df))}
        </span>
        <b>
          {up ? '+' : '−'}
          {Math.abs(ch).toFixed(2)}%
        </b>
      </span>
    </div>
  )
}

// ─── Bento cards: signal toast + 7-session bars ───

export function SignalToast({ A, hi, lo }: { A: Pack; hi: number | null; lo: number | null }) {
  const S = useMemo(() => tradePlan(A, hi, lo), [A, hi, lo])
  const SS = S.S
  return (
    <div className="bt-toast" role="status">
      <span className="bt-toast-ic" aria-hidden="true">
        <Sparkles size={18} strokeWidth={2} />
      </span>
      <div className="bt-toast-tx">
        <b>
          {SS.v} · {SS.sc}/100
        </b>
        <span>
          Confluence engine · {S.long ? 'long' : 'short'} setup
        </span>
      </div>
      <time>now</time>
    </div>
  )
}

export function PerfBars({ A, fmt }: { A: Pack; fmt: Fmt }) {
  const rows = useMemo(() => {
    const n = A.a.length
    const take = Math.min(7, n)
    const out: { d: string; c: number }[] = []
    for (let i = n - take; i < n; i++) {
      out.push({ d: A.dt[i].toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase(), c: A.a[i].c })
    }
    return out
  }, [A])
  if (rows.length < 2) return null
  const lo = Math.min(...rows.map((r) => r.c))
  const hi = Math.max(...rows.map((r) => r.c))
  const span = hi - lo || 1
  const first = rows[0].c
  const last = rows[rows.length - 1].c
  const ret = first ? (last / first - 1) * 100 : 0
  const up = ret >= 0
  return (
    <div className="bt-perf">
      <span className="bt-tag">
        <Activity size={14} strokeWidth={2.2} aria-hidden="true" />
        {rows.length}-session close
      </span>
      <div className="bt-stat">
        <b>
          {up ? '▲ +' : '▼ −'}
          {Math.abs(ret).toFixed(2)}%
        </b>
        <span>
          {fmt.cu}
          {fmt.F(last)} latest
        </span>
      </div>
      <div className="bt-bars" role="img" aria-label={`Last ${rows.length} daily closes, ${up ? 'up' : 'down'} ${Math.abs(ret).toFixed(2)} percent`}>
        {rows.map((r, i) => (
          <div key={i} className={`bt-bar${i === rows.length - 1 ? ' hot' : ''}`} style={st({ '--h': `${28 + ((r.c - lo) / span) * 72}%`, '--i': i })}>
            <i />
            <em>{r.d}</em>
          </div>
        ))}
      </div>
    </div>
  )
}

export function PriceBlock({ s, A, fmt }: { s: Snap; A: Pack | null; fmt: Fmt }) {
  const { F, cu } = fmt
  const df = s.c - s.pc
  const up = df >= 0
  const gp = s.pc ? (s.o / s.pc - 1) * 100 : 0
  const gc = up ? 'var(--good)' : 'var(--bad)'
  const pt = (x: number) => clamp(((x - s.l) / (s.h - s.l || 1)) * 100, 0, 100)
  const n = A?.n ?? 0
  const ak = A?.atr[n - 1] ?? null
  const vma = A?.vma[n - 1] ?? null
  const rv = vma ? s.v / vma : null
  const hi52 = s.hi ?? s.h
  const lo52 = s.lo ?? s.l
  return (
    <div className="hr2">
      <div className="qt">
        <div>
          <span>Previous close</span>
          <b>{F(s.pc)}</b>
        </div>
        <div>
          <span>Open</span>
          <b>{F(s.o)}</b>
          <em className={gp >= 0 ? 'up' : 'dn'}>
            {gp >= 0 ? '▲' : '▼'} {Math.abs(gp).toFixed(2)}% gap
          </em>
        </div>
        <div>
          <span>Session volume</span>
          <b>{fmtVol(s.v)}</b>
          {rv ? (
            <em className={rv > 1.2 ? 'up' : 'qt-meta'}>{rv.toFixed(2)}× 20D avg</em>
          ) : (
            <em className="qt-meta">Shares traded</em>
          )}
        </div>
        <div className="qt-wide">
          <span>52-week range</span>
          <b>
            {cu}
            {F(lo52)}
            <i>–</i>
            {F(hi52)}
          </b>
          <em className="qt-meta">
            {((s.c / hi52 - 1) * 100).toFixed(1)}% from high{ak ? ` / ATR ${((ak / s.c) * 100).toFixed(2)}%` : ''}
          </em>
        </div>
        <div className="qt-range">
          <span>Day range</span>
          <b>
            {F(s.l)}
            <i>–</i>
            {F(s.h)}
          </b>
          <div className="tr" style={st({ '--c': gc })}>
            <u style={{ left: `${Math.min(pt(s.o), pt(s.c))}%`, width: `${Math.max(1.5, Math.abs(pt(s.c) - pt(s.o)))}%` }} />
            <i className="pdot o" style={{ left: `${pt(s.o)}%` }} />
            <i className="pdot" style={{ left: `${pt(s.c)}%` }} />
          </div>
          <small>
            <span>
              <i className="dot2 o" style={st({ '--c': gc })} />
              Open
            </span>
            <span>
              <i className="dot2" style={st({ '--c': gc })} />
              Close
            </span>
          </small>
        </div>
      </div>
    </div>
  )
}

// ─── Full-Width Interactive Chart Stage ──────────────────────────────────────

export interface Headline {
  price: number
  change: number
  changePct: number
}

interface ChartProps {
  view: Pack | null
  tf: TF
  onTf: (t: TF) => void
  layers: Layers
  onLayer?: (k: LayerKey) => void
  chartStyle: ChartStyle
  onChartStyle: (s: ChartStyle) => void
  headline?: Headline | null
  title?: ReactNode
  hi: number | null
  lo: number | null
  fmt: Fmt
  status: ReactNode
  loading?: boolean
  error?: string | null
  onRetry?: () => void
}

interface SegOption<T extends string> {
  value: T
  label: ReactNode
  ariaLabel: string
}

function LiquidSeg<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = '',
}: {
  options: SegOption<T>[]
  value: T
  onChange: (v: T) => void
  ariaLabel: string
  className?: string
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [pill, setPill] = useState<{ left: number; width: number; ready: boolean }>({ left: 0, width: 0, ready: false })

  useLayoutEffect(() => {
    const track = trackRef.current
    if (!track) return
    const sync = () => {
      const btn = track.querySelector<HTMLButtonElement>(`button[data-seg="${CSS.escape(value)}"]`)
      if (btn && btn.offsetWidth > 0) {
        setPill({ left: btn.offsetLeft, width: btn.offsetWidth, ready: true })
      }
    }
    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(track)
    let cancelled = false
    document.fonts?.ready.then(() => {
      if (!cancelled) sync()
    })
    return () => {
      cancelled = true
      ro.disconnect()
    }
  }, [value, options])

  return (
    <div ref={trackRef} className={`ch-seg ${className}`.trim()} role="group" aria-label={ariaLabel}>
      <i
        className="ch-seg-pill"
        aria-hidden="true"
        style={{
          width: pill.width,
          transform: `translate3d(${pill.left}px, 0, 0)`,
          opacity: pill.ready ? 1 : 0,
        }}
      />
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            type="button"
            data-seg={opt.value}
            className={active ? 'on' : ''}
            aria-pressed={active}
            aria-label={opt.ariaLabel}
            onClick={() => onChange(opt.value)}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}

export function ChartPanel({
  view,
  tf,
  onTf,
  layers,
  onLayer,
  chartStyle,
  onChartStyle,
  headline,
  title = 'Price chart',
  hi,
  lo,
  fmt,
  status,
  loading,
  error,
  onRetry,
}: ChartProps) {
  const wrap = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const [width, setWidth] = useState(0)
  const [hover, setHover] = useState<number | null>(null)

  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    let t: ReturnType<typeof setTimeout> | undefined
    const read = () => setWidth(el.clientWidth)
    read()
    const ro = new ResizeObserver(() => {
      clearTimeout(t)
      t = setTimeout(read, 60)
    })
    ro.observe(el)
    return () => {
      ro.disconnect()
      clearTimeout(t)
    }
  }, [])

  const N = view ? viewLength(tf, view) : 0
  const geo = useMemo(
    () => (view && N ? renderChart({ A: view, N, layers, style: chartStyle, width, hi, lo, fmt: fmt.F }) : null),
    [view, N, layers, chartStyle, width, hi, lo, fmt.F],
  )

  const idx = view ? (hover == null ? view.n - 1 : clamp(hover, 0, view.n - 1)) : 0
  const e = view?.a[idx]
  const intraday = view?.k === 'I5' || view?.k === 'I30'
  const stamp = view ? stampLabel(view.dt[idx], intraday) : ''

  useEffect(() => {
    if (!view || !svg.current || !e) return
    const root = svg.current
    const set = (id: string, x: string) => {
      const el = root.querySelector(`#${id}`)
      if (el) el.textContent = x
    }
    set('hvv', `${fmtVol(e.v)}${view.vma[idx] ? `  ·  avg ${fmtVol(view.vma[idx] as number)}` : ''}`)
    set('hrv', view.rsi[idx] == null ? '—' : (view.rsi[idx] as number).toFixed(1))
    set('hmv', `${view.hist[idx] >= 0 ? '+' : '−'}${Math.abs(view.hist[idx]).toFixed(2)}`)
    const g = root.querySelector<SVGGElement>('#xh')
    if (!g || !geo) return
    if (hover == null) {
      g.style.display = 'none'
      return
    }
    const attrs = (id: string, a: Record<string, number | string>) => {
      const el = root.querySelector(`#${id}`)
      if (el) for (const [k, v] of Object.entries(a)) el.setAttribute(k, String(v))
    }
    const x = (idx - geo.s) * geo.w + geo.w / 2
    const y = geo.top + ((geo.mx - e.c) / (geo.mx - geo.mn || 1)) * geo.ph
    const price = fmt.F(e.c)
    const endPrice = view.a[view.n - 1].c
    const since = e.c ? (endPrice / e.c - 1) * 100 : 0
    const timeLabel = idx < view.n - 1 ? `${stamp}  (${since >= 0 ? '+' : '−'}${Math.abs(since).toFixed(1)}% since)` : stamp
    const lw = timeLabel.length * 6.0 + 18
    const lx = clamp(x - lw / 2, 0, geo.pw - lw)
    g.style.display = ''
    attrs('xl', { x1: x, x2: x })
    attrs('yl', { y1: y, y2: y })
    attrs('xd', { cx: x, cy: y })
    root.querySelector<SVGElement>('#xd')?.style.setProperty('display', chartStyle === 'line' ? '' : 'none')
    attrs('xb', { x: lx, width: lw })
    attrs('xt', { x: lx + lw / 2 })
    set('xt', timeLabel)
    attrs('yb', { y: y - 9 })
    attrs('yt', { y: y + 3.5 })
    set('yt', price)
  }, [view, idx, hover, geo, e, stamp, chartStyle, fmt])

  const onMove = (ev: React.PointerEvent<SVGSVGElement>) => {
    if (!geo || !view) return
    const r = ev.currentTarget.getBoundingClientRect()
    const vbw = parseFloat(geo.viewBox.split(' ')[2])
    const x = ((ev.clientX - r.left) / r.width) * vbw
    if (x > geo.pw || x < 0) return
    setHover(clamp(geo.s + Math.floor(x / geo.w), geo.s, view.n - 1))
  }

  const s0 = view && N ? view.n - N : 0
  const lastBar = view?.a[view.n - 1]
  const base = view ? (s0 > 0 ? view.a[s0 - 1].c : view.a[s0].o) : null
  const pr = periodReturn(base, lastBar?.c)
  const today = useMemo(
    () =>
      headline ??
      (lastBar && view && view.n > 1
        ? { price: lastBar.c, change: lastBar.c - view.a[view.n - 2].c, changePct: (lastBar.c / view.a[view.n - 2].c - 1) * 100 }
        : null),
    [headline, lastBar, view],
  )

  const headerChange = useMemo(() => {
    if (tf === '1D' && today) {
      return {
        diff: today.change,
        pct: today.changePct,
        suffix: 'since open',
      }
    }
    if (pr !== null && base != null && lastBar) {
      return {
        diff: lastBar.c - base,
        pct: pr,
        suffix: tf === 'All' ? 'all time' : `over ${periodLabel(tf)}`,
      }
    }
    if (today) {
      return {
        diff: today.change,
        pct: today.changePct,
        suffix: 'today',
      }
    }
    return null
  }, [tf, today, pr, base, lastBar])

  const tfOptions = useMemo<SegOption<TF>[]>(() => TIMEFRAMES.map((t) => ({ value: t, label: t, ariaLabel: t })), [])
  const typeOptions = useMemo<SegOption<ChartStyle>[]>(
    () => [
      {
        value: 'line',
        ariaLabel: 'Line chart',
        label: <LineIcon className="h-4 w-4" />,
      },
      {
        value: 'candle',
        ariaLabel: 'Candlestick chart',
        label: <CandleIcon className="h-4 w-4" />,
      },
    ],
    [],
  )

  return (
    <div className="pn ch">
      <div className="ch-win" aria-hidden="true">
        <i />
        <i />
        <i />
        <span>Live chart</span>
      </div>
      {/* Header: Title + Big Price + Change on left, Liquid Glass Timeframe pill on right */}
      <div className="ch-head">
        <div className="ch-head-left">
          {title ? <h3>{title}</h3> : null}
          {today && (
            <div className="ch-px-row">
              <span className="ch-px">
                <span className="ch-cu">{fmt.cu}</span>
                <span className="ch-px-val">{fmt.F(today.price)}</span>
              </span>
              {headerChange && (
                <span className={`ch-chg ${headerChange.diff >= 0 ? 'up' : 'dn'}`}>
                  {headerChange.diff >= 0 ? '+' : '−'}
                  {fmt.F(Math.abs(headerChange.diff))} ({headerChange.pct >= 0 ? '+' : '−'}
                  {Math.abs(headerChange.pct).toFixed(2)}%) {headerChange.suffix}
                </span>
              )}
            </div>
          )}
        </div>
        <LiquidSeg options={typeOptions} value={chartStyle} onChange={onChartStyle} ariaLabel="Chart type" className="ch-seg-type" />
        <LiquidSeg options={tfOptions} value={tf} onChange={onTf} ariaLabel="Time range" className="ch-seg-tf" />
      </div>

      {/* Toolbar: the 9 indicator chips on one line */}
      {onLayer && (
        <div className="ch-bar">
          <div className="ch-chips" role="group" aria-label="Chart overlays and indicators">
            {LAYER_DEFS.map((l) => {
              const Icon = LAYER_ICONS[l.key]
              return (
                <button
                  key={l.key}
                  type="button"
                  className={`ch-chip${layers[l.key] ? ' on' : ''}`}
                  aria-pressed={layers[l.key]}
                  style={st({ '--c': l.color })}
                  onClick={() => onLayer(l.key)}
                >
                  <b aria-hidden="true" />
                  <Icon className="ch-chip-ic" aria-hidden="true" strokeWidth={2} />
                  {l.label}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Interactive Chart Canvas */}
      <div className={`sw${!geo && !loading ? ' is-collapsed' : ''}`} ref={wrap}>
        {geo ? (
          <svg
            id="sv"
            ref={svg}
            viewBox={geo.viewBox}
            style={{ height: geo.height }}
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
            dangerouslySetInnerHTML={{ __html: geo.svg }}
          />
        ) : error ? (
          <div style={{ padding: 24 }}>
            <PanelState error={error} what="price candles" onRetry={onRetry} />
          </div>
        ) : (
          <div className="empty" style={{ padding: 24 }} role="status">
            {status}
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Unified Confluence Engine + Confluence Plan (Right of Price Chart) ────

const FN = { t: 'Trend', m: 'Momentum', s: 'Short-term', v: 'Volume flow', o: 'OB structure' } as const
const FN_ICON: Record<keyof typeof FN, LucideIcon> = { t: TrendingUp, m: Gauge, s: Zap, v: Waves, o: BoxSelect }
const tone = (q: number) => (q >= 56 ? 'var(--good)' : q >= 44 ? 'var(--acc2)' : 'var(--bad)')

export function SideRail({
  A,
  hi,
  lo,
  fmt,
}: {
  A: Pack
  hi: number | null
  lo: number | null
  fmt: Fmt
}) {
  const { F, cu } = fmt
  const S = useMemo(() => tradePlan(A, hi, lo), [A, hi, lo])
  const SS = S.S
  const col = tone(SS.sc)
  const rr = (t: number) => `${(Math.abs(t - S.en) / S.rk).toFixed(1)}R`
  const VIcon = SS.sc >= 56 ? TrendingUp : SS.sc >= 44 ? Activity : TrendingDown
  const SideIcon = S.long ? TrendingUp : TrendingDown
  const ladder = [
    ...[...S.tg]
      .map((t, i) => ({ k: `t${i}`, Icon: Target, label: `Target ${i + 1}`, v: t, tag: rr(t), c: 'var(--good)' }))
      .reverse(),
    { k: 'en', Icon: Crosshair, label: S.ob ? `Entry · ${S.long ? 'bull' : 'bear'} OB` : 'Entry · market', v: S.en, tag: 'Entry', c: 'var(--acc)' },
    { k: 'sp', Icon: ShieldAlert, label: 'Stop', v: S.sp, tag: '−1R', c: 'var(--bad)' },
  ]
  return (
    <aside className="pn confluence-unified">
      <div className="ce-head">
        <span className="ce-ic" aria-hidden="true">
          <Radar size={17} strokeWidth={2.2} />
        </span>
        <div className="lb">Confluence engine</div>
      </div>

      <div className="ce-score" style={st({ '--c': col })}>
        <div className="ce-num">
          <b>{SS.sc}</b>
          <span>/ 100</span>
        </div>
        <div className="ce-side">
          <span className="ce-verdict">
            <VIcon size={14} strokeWidth={2.6} aria-hidden="true" />
            {SS.v}
          </span>
          <span className="ce-bias">
            <SideIcon size={13} strokeWidth={2.6} aria-hidden="true" />
            {S.long ? 'Long' : 'Short'} bias · flips at 50
          </span>
        </div>
      </div>

      <div className="ce-factors">
        {(Object.keys(FN) as (keyof typeof FN)[]).map((k) => {
          const q = SS.f[k]
          const Icon = FN_ICON[k]
          return (
            <div className="ce-f" key={k} style={st({ '--c': tone(q), '--w': `${clamp(q, 0, 100)}%` })}>
              <span className="ce-f-n">
                <Icon size={14} strokeWidth={2.4} aria-hidden="true" />
                {FN[k]}
              </span>
              <span className="ce-bar" aria-hidden="true">
                <i />
              </span>
              <b>{q}</b>
            </div>
          )
        })}
      </div>

      <div className="ce-plan-h">
        <div className="lb">Confluence plan · {S.long ? 'long' : 'short'} setup</div>
      </div>
      <div className="ce-lad">
        {ladder.map(({ k, Icon, label, v, tag, c }) => (
          <div key={k} style={st({ '--c': c })}>
            <Icon size={15} strokeWidth={2.4} aria-hidden="true" />
            <span>{label}</span>
            <b>
              {cu}
              {F(v)}
            </b>
            <em>{tag}</em>
          </div>
        ))}
      </div>
    </aside>
  )
}

// ─── Chapter 4: Market Structure Lab ─────────────────────────────────────────

export function ObScanner({ A, fmt }: { A: Pack; fmt: Fmt }) {
  const { F } = fmt
  const c = A.a[A.n - 1].c
  const ob = A.ob
    .filter((z) => !z.mit)
    .sort((x, y) => Math.abs(c - (x.top + x.bot) / 2) - Math.abs(c - (y.top + y.bot) / 2))
    .slice(0, 6)
  return (
    <div className="pn pn-ob">
      <h3>Order block scanner</h3>
      <div className="sub">
        Unmitigated opposite candles before ≥1.1× ATR moves within 3 bars. Higher strength indicates a more forceful departure.
      </div>
      <TableWrap>
        <table>
          <thead>
            <tr>
              <th>Type</th>
              <th>Zone</th>
              <th>Dist.</th>
              <th>Strength</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {ob.length ? (
              ob.map((z) => {
                const dd = ((z.top + z.bot) / 2 / c - 1) * 100
                return (
                  <tr key={z.i}>
                    <td>
                      <span className={`tg ${z.t === 'b' ? 'u' : 'd'}`}>{z.t === 'b' ? 'Bull' : 'Bear'}</span>
                    </td>
                    <td>
                      {F(z.bot)} – {F(z.top)}
                    </td>
                    <td className={dd >= 0 ? 'up' : 'dn'}>
                      {dd >= 0 ? '+' : ''}
                      {dd.toFixed(1)}%
                    </td>
                    <td>
                      <span className="sb">
                        <i style={{ width: `${z.str}%` }} />
                      </span>{' '}
                      {z.str}
                    </td>
                    <td>{z.te ? `Tested ×${z.te}` : 'Fresh'}</td>
                  </tr>
                )
              })
            ) : (
              <tr>
                <td colSpan={5}>No unmitigated blocks in range</td>
              </tr>
            )}
          </tbody>
        </table>
      </TableWrap>
    </div>
  )
}

export function VolumeProfilePanel({
  view,
  tf,
  fmt,
  loading,
  error,
  onRetry,
}: {
  view: Pack | null
  tf: TF
  fmt: Fmt
  loading?: boolean
  error?: string | null
  onRetry?: () => void
}) {
  const vp = useMemo(() => (view ? volumeProfile(view, viewLength(tf, view)) : null), [view, tf])
  if (!vp) {
    return (
      <div className="pn pn-vp">
        <h3>Volume profile</h3>
        <PanelState loading={loading ?? !error} error={error} what="volume profile" onRetry={onRetry} />
      </div>
    )
  }
  const { F } = fmt
  const R0 = (x: number) => (vp.span < 30 ? F(x) : F(x).replace(/\.\d+$/, ''))
  return (
    <div className="pn pn-vp">
      <h3>Volume profile</h3>
      <div className="sub">
        POC{' '}
        <b className="mono" style={{ color: 'var(--acc2)' }}>
          {F(vp.poc)}
        </b>{' '}
        · value area {R0(vp.vaLow)} – {R0(vp.vaHigh)} · outlined = price
      </div>
      <div className="vp">
        {[...vp.bins]
          .map((b, i) => ({ b, i }))
          .reverse()
          .map(({ b, i }, k) => (
            <div key={i} className={`${b.poc ? 'poc ' : b.va ? 'va ' : ''}${b.cur ? 'cur' : ''}`}>
              <span>{R0(b.mid)}</span>
              <i style={st({ '--w': `${b.w}%`, animationDelay: `${k * 0.03}s` })} />
            </div>
          ))}
      </div>
    </div>
  )
}

export function MaMatrix({ A, fmt }: { A: Pack; fmt: Fmt }) {
  const { F } = fmt
  const n = A.n
  const c = A.a[n - 1].c
  const rows = (
    [
      ['SMA 20', 's20', 'var(--s20)'],
      ['SMA 50', 's50', 'var(--s50)'],
      ['SMA 200', 's200', 'var(--s200)'],
    ] as const
  ).map(([label, k, color]) => {
    const v = A[k][n - 1]
    const p = A[k][n - 6]
    return { label, color, v, dd: v ? (c / v - 1) * 100 : null, sl: v && p ? v / p - 1 : null }
  })
  const s50 = A.s50[n - 1]
  const s200 = A.s200[n - 1]
  let cross = 0
  for (let i = n - 1; i > 200; i--) {
    const a = A.s50[i]
    const b = A.s200[i]
    const a0 = A.s50[i - 1]
    const b0 = A.s200[i - 1]
    if (a != null && b != null && a0 != null && b0 != null && a > b !== a0 > b0) {
      cross = i
      break
    }
  }
  const above = s50 != null && s200 != null && s50 > s200
  const rsi = A.rsi[n - 1]
  const hist = A.hist[n - 1]
  const rsiState = rsi == null ? null : rsi > 70 ? 'Overbought' : rsi < 30 ? 'Oversold' : 'Neutral'
  return (
    <div className="pn pn-ma">
      <div className="ma-head">
        <span className="ce-ic" aria-hidden="true">
          <LayersIcon size={17} strokeWidth={2.2} />
        </span>
        <div>
          <h3>Moving-average matrix</h3>
          <div className="sub">Where price sits against its averages, and which way they lean</div>
        </div>
      </div>

      <div className="ma-cols">
        {rows.map((r) => {
          const up = r.sl != null && r.sl >= 0
          const dd = r.dd
          const w = dd == null ? 0 : Math.min(Math.abs(dd) / 10, 1) * 50
          return (
            <div className="ma-col" key={r.label} style={st({ '--c': r.color })}>
              <div className="ma-row">
                <span className="ma-name">
                  <i aria-hidden="true" />
                  {r.label}
                </span>
                {r.sl != null && (
                  <span className={`ma-slope ${up ? 'up' : 'dn'}`}>
                    {up ? <ArrowUpRight size={14} strokeWidth={2.6} aria-hidden="true" /> : <ArrowDownRight size={14} strokeWidth={2.6} aria-hidden="true" />}
                    {up ? 'Rising' : 'Falling'}
                  </span>
                )}
              </div>
              <b className="ma-val">{r.v == null ? '—' : F(r.v)}</b>
              <div className="ma-dist" role="img" aria-label={dd == null ? 'No distance' : `Price is ${Math.abs(dd).toFixed(1)} percent ${dd >= 0 ? 'above' : 'below'} the average`}>
                <span className="ma-track">
                  <i className={dd != null && dd < 0 ? 'dn' : 'up'} style={st({ '--w': `${w}%` })} />
                </span>
                <span className={`ma-ddv ${dd == null ? '' : dd >= 0 ? 'up' : 'dn'}`}>
                  {dd == null ? '—' : `${dd >= 0 ? '▲ +' : '▼ '}${dd.toFixed(1)}% ${dd >= 0 ? 'above' : 'below'}`}
                </span>
              </div>
            </div>
          )
        })}
      </div>

      <div className="ma-state">
        {s50 != null && s200 != null && (
          <div className="ma-st" style={st({ '--c': above ? 'var(--good)' : 'var(--bad)' })}>
            <span className="ma-name">
              <GitMerge size={15} strokeWidth={2.4} aria-hidden="true" />
              Trend structure
            </span>
            <b>{above ? '50 above 200' : '50 below 200'}</b>
            <span className="ma-note">{cross > 0 ? `${above ? 'Golden' : 'Death'} cross ${n - 1 - cross} bars ago` : 'No recent cross'}</span>
          </div>
        )}
        {rsi != null && (
          <div className="ma-st" style={st({ '--c': rsi > 70 ? 'var(--bad)' : rsi < 30 ? 'var(--good)' : 'var(--acc2)' })}>
            <span className="ma-name">
              <Gauge size={15} strokeWidth={2.4} aria-hidden="true" />
              RSI 14
            </span>
            <b>
              {rsi.toFixed(1)} <small>{rsiState}</small>
            </b>
            <span className="ma-note">Oversold below 30 · overbought above 70</span>
          </div>
        )}
        <div className="ma-st" style={st({ '--c': hist >= 0 ? 'var(--good)' : 'var(--bad)' })}>
          <span className="ma-name">
            <Waves size={15} strokeWidth={2.4} aria-hidden="true" />
            MACD histogram
          </span>
          <b>
            {signed(hist)} <small>{hist >= 0 ? 'Bullish' : 'Bearish'}</small>
          </b>
          <span className="ma-note">{hist >= 0 ? 'Momentum above signal line' : 'Momentum below signal line'}</span>
        </div>
      </div>
    </div>
  )
}

/** Consolidated Market Structure Lab with mobile view switcher to prevent vertical fatigue. */
export function StructureLab({
  A,
  view,
  tf,
  fmt,
  dailyLoading,
  dailyError,
  viewLoading,
  viewError,
  onRetryDaily,
  onRetryView,
  profile,
  results,
}: {
  A: Pack | null
  view: Pack | null
  tf: TF
  fmt: Fmt
  dailyLoading: boolean
  dailyError: string | null
  viewLoading: boolean
  viewError: string | null
  onRetryDaily: () => void
  onRetryView: () => void
  /** Company profile card, rendered in the third slot. */
  profile?: ReactNode
  /** Results / fundamental-data card, rendered full width below. */
  results?: ReactNode
}) {
  const [tab, setTab] = useState<'ob' | 'vp' | 'pf' | 'co'>('ob')
  return (
    <div className="structure-lab">
      <div className="lab-head">
        <div>
          <div className="lb">Market structure</div>
          <h3 className="lab-title">Order flow & trend structure</h3>
        </div>
        <div className="seg lab-tabs" role="tablist" aria-label="Structure views">
          {(
            [
              ['ob', 'Order blocks'],
              ['vp', 'Volume profile'],
              ['pf', 'Company'],
              ['co', 'Results'],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="r3" data-active-tab={tab}>
        <div className="lab-slot" data-tab="ob">
          {A ? (
            <ObScanner A={A} fmt={fmt} />
          ) : (
            <div className="pn">
              <h3>Order block scanner</h3>
              <PanelState loading={dailyLoading} error={dailyError} what="order blocks" onRetry={onRetryDaily} />
            </div>
          )}
        </div>
        <div className="lab-slot" data-tab="vp">
          <VolumeProfilePanel view={view} tf={tf} fmt={fmt} loading={viewLoading} error={viewError} onRetry={onRetryView} />
        </div>
        <div className="lab-slot" data-tab="pf">
          {profile}
        </div>
        <div className="lab-slot" data-tab="co">
          {results}
        </div>
      </div>
    </div>
  )
}

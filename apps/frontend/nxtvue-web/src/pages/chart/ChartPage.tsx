import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowUpRight, Layers as LayersIcon, Search } from 'lucide-react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  fetchClock,
  fetchCongress,
  fetchDisclosures,
  fetchEarnings,
  fetchLiveQuote,
  fetchNews,
  fetchScan,
  fetchSetups,
  fetchTimeMachine,
  fetchTrade,
  fetchUsFundamentals,
} from '@/api/desk'
import { fetchIndiaFundamentals } from '@/api/india'
import { usePolled } from '@/hooks/usePolled'
import { chartPath, normalizeMarket, resolveSymbol } from '@/utils/resolveSymbol'
import { TIMEFRAMES, TFS, type TF } from './chartMath'
import { LAYER_DEFS, type LayerKey, type Layers } from './chartSvg'
import { currencySign, hasAnnual, hasHolding, hasQuality, localeFor, makeFmt, withSelf } from './chartFormat'
import { useTheme } from '@/hooks/useTheme'
import { ChartPanel, HeroPrice, MaMatrix, PerfBars, PriceBlock, SideRail, StructureLab, type Snap } from './ChartPanels'
import { DeskWorkspace } from './DeskPanels'
import { AnnualCard, HoldingCard, PeersCard, QualityCard } from './Quality'
import { IndiaFundamentalsPanels, QuarterlyChart, UsFundamentalsPanels } from './Fundamentals'
import { Chapter, CompanyLogo, IndicesModal, PanelState } from './ChartUi'
import { usePack } from './useChartData'
import { useChartStyle } from '@/components/charts/useChartStyle'
import './chart.css'
import './bento.css'

const DEFAULT_SYMBOL = { india: 'RELIANCE', us: 'NVDA' } as const
const TF_KEY = 'nxtvue_chart_tf'
const LAYERS_KEY = 'nxtvue_chart_layers'

const DEFAULT_LAYERS: Layers = {
  ob: false,
  fvg: false,
  sr: true,
  s20: true,
  s50: true,
  s200: false,
  vol: true,
  rsi: true,
  macd: false,
}

function loadLayers(): Layers {
  try {
    const raw = localStorage.getItem(LAYERS_KEY)
    if (!raw) return DEFAULT_LAYERS
    const parsed = JSON.parse(raw) as Partial<Layers>
    const next = { ...DEFAULT_LAYERS }
    for (const { key } of LAYER_DEFS) {
      if (typeof parsed[key] === 'boolean') next[key] = parsed[key]!
    }
    return next
  } catch {
    return DEFAULT_LAYERS
  }
}

function loadTf(): TF {
  try {
    const raw = localStorage.getItem(TF_KEY) as TF | null
    return raw && (TIMEFRAMES as readonly string[]).includes(raw) ? raw : '6M'
  } catch {
    return '6M'
  }
}

const MIN = 60_000

export function ChartPage() {
  const { symbol: routeSymbol } = useParams<{ symbol: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const tab = normalizeMarket(searchParams.get('market'))
  const activeSymbol = routeSymbol ?? DEFAULT_SYMBOL[tab]
  const resolved = resolveSymbol(activeSymbol, tab)
  const h = resolved.history
  const isUs = resolved.market === 'us'
  const isIndia = resolved.market === 'india'
  const deskMarket = isIndia ? 'india' : 'us'
  const hasDesk = isUs || isIndia
  const sym = h?.symbol ?? resolved.symbol
  const mkt = h?.market ?? 'us'

  const { theme } = useTheme()

  const [tf, setTf] = useState<TF>(loadTf)
  const [layers, setLayers] = useState<Layers>(loadLayers)
  const [chartStyle, setChartStyle] = useChartStyle()
  const [showSticky, setShowSticky] = useState(false)

  useEffect(() => {
    localStorage.setItem(TF_KEY, tf)
  }, [tf])

  useEffect(() => {
    localStorage.setItem(LAYERS_KEY, JSON.stringify(layers))
  }, [layers])

  useEffect(() => {
    const onScroll = () => setShowSticky(window.scrollY > 300)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // One-shot entrance choreography (detached afterwards so it never replays on data refresh)
  const rootRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    el.classList.add('motion-pending')
    let run: number | undefined
    let done: number | undefined
    const go = () => {
      el.classList.remove('motion-pending')
      el.classList.add('entrance-run')
      done = window.setTimeout(() => el.classList.remove('entrance-run'), 1850)
    }
    const start = window.setTimeout(go, 700)
    document.fonts?.ready.then(() => {
      window.clearTimeout(start)
      if (!el.classList.contains('entrance-run')) run = window.setTimeout(go, 30)
    })
    const failsafe = window.setTimeout(() => el.classList.remove('motion-pending', 'entrance-run'), 2400)
    return () => {
      window.clearTimeout(start)
      window.clearTimeout(run)
      window.clearTimeout(done)
      window.clearTimeout(failsafe)
      el.classList.remove('motion-pending', 'entrance-run')
    }
  }, [])

  const budget: number | null = null

  // ── Live data ────────────────────────────────────────────────────────────
  const quote = usePolled(h ? `quote:${mkt}:${sym}` : null, (s) => fetchLiveQuote(sym, mkt, s), 5_000)
  const viewKind = TFS[tf][0]
  const daily = usePack(h, 'A')
  const alt = usePack(h, viewKind === 'A' ? null : viewKind)
  const view = viewKind === 'A' ? daily.data : alt.data
  const viewLoading = viewKind === 'A' ? daily.loading : alt.loading
  const viewError = viewKind === 'A' ? daily.error : alt.error
  const retryView = viewKind === 'A' ? daily.refresh : alt.refresh

  const fundKey = isUs ? `fu:${sym}` : isIndia ? `fi:${sym}` : null
  const usFund = usePolled(isUs ? fundKey : null, (s) => fetchUsFundamentals(sym, s), 10 * MIN)
  const inFund = usePolled(isIndia ? fundKey : null, (s) => fetchIndiaFundamentals(sym, s), 10 * MIN)

  const deskKey = (k: string) => (h && resolved.market !== 'global' ? `${k}:${mkt}:${sym}` : null)
  const dKey = (k: string, extra = '') => (hasDesk ? `${k}:${deskMarket}:${sym}${extra}` : null)
  const clock = usePolled(hasDesk ? `clock:${deskMarket}` : null, (s) => fetchClock(deskMarket, s), 15_000)
  const trade = usePolled(dKey('trade', `:${budget ?? ''}`), (s) => fetchTrade(sym, deskMarket, budget, s), 15_000)
  const tm = usePolled(dKey('tm'), (s) => fetchTimeMachine(sym, deskMarket, s), 2 * MIN)
  const companyName = usFund.data?.name ?? inFund.data?.name ?? null
  const indices = inFund.data?.indices ?? []
  const [idxOpen, setIdxOpen] = useState(false)
  const logoSrc = isIndia ? (inFund.data?.logo ?? null) : isUs ? `https://images.financialmodelingprep.com/symbol/${sym}.png` : null
  const newsReady = !isIndia || inFund.data !== null || inFund.error !== null
  const news = usePolled(newsReady ? deskKey(isIndia ? `news:${companyName ?? ''}` : 'news') : null, (s) => fetchNews(sym, mkt, companyName, s), 2 * MIN)
  const earnings = usePolled(deskKey('earn'), (s) => fetchEarnings(sym, mkt, s), 10 * MIN)
  const setups = usePolled(deskKey('setups'), (s) => fetchSetups(sym, mkt, s), 5 * MIN)
  const scan = usePolled(hasDesk ? `scan:${deskMarket}` : null, (s) => fetchScan(deskMarket, s), 5 * MIN)
  const congress = usePolled(isUs ? 'congress' : null, fetchCongress, 10 * MIN)
  const disclosures = usePolled(isIndia ? `disc:${sym}` : null, (s) => fetchDisclosures(sym, s), 5 * MIN)

  // ── Header snapshot ──────────────────────────────────────────────────────
  const A = daily.data
  const snap: Snap | null = useMemo(() => {
    const q = quote.data
    const last = A?.a[A.n - 1]
    const prev = A && A.n > 1 ? A.a[A.n - 2] : last
    const w52 = A ? A.a.slice(-252) : []
    const hi52 = q?.high52w ?? (w52.length ? Math.max(...w52.map((e) => e.h)) : null)
    const lo52 = q?.low52w ?? (w52.length ? Math.min(...w52.map((e) => e.l)) : null)
    if (q) {
      return {
        o: q.open ?? last?.o ?? q.price,
        h: q.high ?? last?.h ?? q.price,
        l: q.low ?? last?.l ?? q.price,
        c: q.price,
        v: q.volume ?? last?.v ?? 0,
        pc: q.prevClose ?? prev?.c ?? q.price,
        hi: hi52,
        lo: lo52,
        note: `Synced ${(quote.updatedAt ?? new Date()).toLocaleTimeString('en-GB')}`,
      }
    }
    if (last && prev && A) {
      return { ...last, pc: prev.c, hi: hi52, lo: lo52, note: `Daily close · ${A.dt[A.n - 1].toISOString().slice(0, 10)}` }
    }
    return null
  }, [quote.data, quote.updatedAt, A])

  const cur = quote.data?.currency ?? (isIndia ? 'INR' : 'USD')
  const fmt = useMemo(() => ({ cu: currencySign(cur), F: makeFmt(localeFor(cur)), loc: localeFor(cur) }), [cur])

  const switchMarket = (next: 'india' | 'us') => {
    if (next !== tab || resolved.market === 'global') navigate(chartPath(DEFAULT_SYMBOL[next], next))
  }
  const openUs = (s: string) => navigate(chartPath(s, 'us'))
  const openDesk = (s: string) => navigate(chartPath(s, deskMarket))

  const fund = usFund.data ?? inFund.data
  const tags: { t: string; c: string }[] = []
  if (fund?.sector) tags.push({ t: fund.sector, c: 'a' })
  if (fund?.industry) tags.push({ t: fund.industry, c: '' })
  if (inFund.data?.marketCapLabel) tags.push({ t: inFund.data.marketCapLabel, c: '' })

  const peers = withSelf(inFund.data?.peers ?? [], inFund.data, snap?.c ?? null)
  const showAnnual = isIndia && hasAnnual(inFund.data)
  const showPeers = isIndia && peers.length >= 2
  const showQuality = isIndia && hasQuality(inFund.data)
  const noData = !h
    ? 'No price history is available for this instrument.'
    : daily.error ?? (daily.loading ? 'Loading candles…' : '')
  const showHolding = isIndia && hasHolding(inFund.data)
  const showQuote = !(isIndia && showAnnual)
  const perfCard = (
    <div className="bt-card bt-perfc">
      {A ? <PerfBars A={A} fmt={fmt} /> : <PanelState loading={daily.loading} error={daily.error} what="recent sessions" empty={noData || undefined} onRetry={daily.refresh} />}
    </div>
  )
  const chartStatus = view || !noData ? (alt.error && viewKind !== 'A' ? alt.error : 'Loading candles…') : noData
  const snapPct = snap && snap.pc ? (snap.c / snap.pc - 1) * 100 : null

  return (
    <div className="nxc" data-theme={theme} ref={rootRef}>
      {/* Sticky liquid-glass mini-ticker bar after scrolling past Hero */}
      <div className={`nx-sticky${showSticky && snap ? ' is-shown' : ''}`} aria-hidden={!showSticky || !snap}>
        <div className="nx-sticky-in">
          <div className="nx-sticky-id">
            <b>{resolved.displayName}</b>
            {snap && (
              <>
                <span className="mono">
                  {fmt.cu}
                  {fmt.F(snap.c)}
                </span>
                {snapPct !== null && (
                  <em className={snapPct >= 0 ? 'up' : 'dn'}>
                    {snapPct >= 0 ? '+' : '−'}
                    {Math.abs(snapPct).toFixed(2)}%
                  </em>
                )}
              </>
            )}
          </div>
          <nav className="nx-sticky-nav" aria-label="Jump to section">
            <a href="#ch-chart">Chart & Confluence</a>
            <a href="#ch-structure">Structure</a>
            {resolved.market !== 'global' && <a href="#ch-desk">Desk</a>}
          </nav>
        </div>
      </div>

      <div className="mainw" id="top">
        {/* Bento stage: search, identity, chart, 7-session bars, quote stats, confluence engine */}
        <Chapter id="ch-hero" immediate className="hero-stage">
          <div className={`bt-grid${showAnnual ? ' has-annual' : ''}${showPeers ? ' has-peer' : ''}${showQuality ? ' has-quality' : ''}${showHolding ? ' has-hold' : ''}`}>
            <div className="bt-col bt-col-l">
            <div className="bt-card bt-id">
              <div className="bt-find">
                <SymbolForm key={activeSymbol} initial={activeSymbol} market={tab} />
                <div className="seg" role="group" aria-label="Market">
                  {(['india', 'us'] as const).map((m) => (
                    <button key={m} type="button" className={resolved.market === m ? 'on' : ''} aria-pressed={resolved.market === m} onClick={() => switchMarket(m)}>
                      {m === 'india' ? 'India' : 'US'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="hl">
                <div className="sy-wrap">
                  <div className="sy-row">
                    <h1 className="sy">{resolved.displayName}</h1>
                    {indices.length > 0 && (
                      <button type="button" className="sy-idx" aria-haspopup="dialog" onClick={() => setIdxOpen(true)}>
                        <LayersIcon size={13} aria-hidden="true" />
                        {indices.length} {indices.length === 1 ? 'index' : 'indices'}
                      </button>
                    )}
                  </div>
                  {(companyName || logoSrc) && (
                    <div className="sy-co">
                      <CompanyLogo src={logoSrc} name={companyName ?? resolved.displayName} />
                      {companyName && <span className="sy-name">{companyName}</span>}
                    </div>
                  )}
                </div>
                <div className="hl-price">
                  {snap ? (
                    <HeroPrice s={snap} fmt={fmt} />
                  ) : (
                    <div className="nm">{quote.loading ? 'Loading instrument…' : ''}</div>
                  )}
                  {tags.length > 0 && (
                    <div className="tags">
                      {tags.map((t) => (
                        <span key={t.t} className={`tg ${t.c}`}>
                          {t.t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              {idxOpen && indices.length > 0 && (
                <IndicesModal
                  indices={indices}
                  company={companyName ?? resolved.displayName}
                  theme={theme}
                  onClose={() => setIdxOpen(false)}
                />
              )}
              <div className="bt-stats">
                {snap ? (
                  <PriceBlock s={snap} A={A} fmt={fmt} />
                ) : (
                  <PanelState
                    loading={quote.loading || daily.loading}
                    error={quote.error && !quote.data ? (/not found|404|no data|no quote found|no price data/i.test(quote.error) ? 'Symbol not found' : quote.error) : null}
                    what="live quote"
                    onRetry={quote.refresh}
                  />
                )}
              </div>
            </div>
            {showQuality && inFund.data && (
              <div className="bt-card bt-quality">
                <QualityCard d={inFund.data} />
              </div>
            )}
            </div>

            <div className={`bt-col bt-col-m${showHolding ? ' has-hold' : ''}`}>
            <div className="bt-card bt-hero" id="ch-chart">
              <ChartPanel
                view={view}
                tf={tf}
                onTf={setTf}
                layers={layers}
                onLayer={(k: LayerKey) => setLayers((l) => ({ ...l, [k]: !l[k] }))}
                chartStyle={chartStyle}
                onChartStyle={setChartStyle}
                headline={snap && snap.pc ? { price: snap.c, change: snap.c - snap.pc, changePct: (snap.c / snap.pc - 1) * 100 } : null}
                hi={snap?.hi ?? null}
                lo={snap?.lo ?? null}
                fmt={fmt}
                status={chartStatus}
                loading={viewLoading}
                error={viewError}
                onRetry={retryView}
              />
            </div>
            {showHolding && inFund.data && (
              <div className="bt-card bt-hold">
                <HoldingCard d={inFund.data} />
              </div>
            )}
            </div>

            <div className="bt-col bt-col-r">
            <div className="bt-card bt-engine">
              {A ? (
                <SideRail A={A} hi={snap?.hi ?? null} lo={snap?.lo ?? null} fmt={fmt} />
              ) : (
                <aside className="pn confluence-unified">
                  <div className="lb" style={{ marginBottom: 10 }}>
                    Confluence engine
                  </div>
                  <PanelState loading={daily.loading} error={daily.error} what="confluence analysis" empty={noData || undefined} onRetry={daily.refresh} />
                </aside>
              )}
            </div>

            {showQuote && (
              <div className="bt-card bt-quote">
                <QuarterlyChart market={isUs ? 'us' : isIndia ? 'india' : 'global'} us={usFund} india={inFund} />
              </div>
            )}

            {showAnnual && inFund.data && (
              <div className="bt-card bt-annual">
                <AnnualCard d={inFund.data} />
              </div>
            )}

            {perfCard}
            </div>

            {showPeers && (
              <div className="bt-card bt-peer">
                <PeersCard peers={peers} name={inFund.data?.name ?? inFund.data?.symbol ?? activeSymbol} />
              </div>
            )}
            <div className="bt-card bt-ma">
              {A ? (
                <MaMatrix A={A} fmt={fmt} />
              ) : (
                <div className="pn pn-ma">
                  <h3>Moving-average matrix</h3>
                  <PanelState loading={daily.loading} error={daily.error} what="moving averages" onRetry={daily.refresh} />
                </div>
              )}
            </div>
          </div>
        </Chapter>

        {/* Chapter 3: Market Structure, Company Details & Quarterly Profits */}
        <Chapter id="ch-structure">
          <StructureLab
            A={A}
            view={view}
            tf={tf}
            fmt={fmt}
            dailyLoading={daily.loading}
            dailyError={daily.error}
            viewLoading={viewLoading}
            viewError={viewError}
            onRetryDaily={daily.refresh}
            onRetryView={retryView}
            profile={isUs ? <UsFundamentalsPanels f={usFund} part="profile" /> : isIndia ? <IndiaFundamentalsPanels f={inFund} part="profile" /> : null}
            results={isUs ? <UsFundamentalsPanels f={usFund} part="results" /> : isIndia ? <IndiaFundamentalsPanels f={inFund} part="results" /> : null}
          />
        </Chapter>

        {/* Chapter 4: Intraday Desk & Market Intelligence */}
        {resolved.market !== 'global' && (
          <Chapter id="ch-desk">
            <DeskWorkspace
              hasDesk={hasDesk}
              isUs={isUs}
              deskMarket={deskMarket}
              sym={sym}
              displayName={resolved.displayName}
              budget={budget}
              cu={fmt.cu}
              clock={clock}
              trade={trade}
              tm={tm}
              news={news}
              earnings={earnings}
              setups={setups}
              scan={scan}
              congress={congress}
              disclosures={disclosures}
              openDesk={openDesk}
              openUs={openUs}
              inFund={isIndia ? inFund : undefined}
            />
          </Chapter>
        )}
      </div>
    </div>
  )
}

function SymbolForm({ initial, market }: { initial: string; market: 'india' | 'us' }) {
  const navigate = useNavigate()
  const [value, setValue] = useState(initial)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const next = value.trim().toUpperCase()
    if (next) navigate(chartPath(next, market))
  }
  return (
    <form onSubmit={submit} role="search" style={{ display: 'contents' }}>
      <label htmlFor="chart-symbol" className="sr-only" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
        Ticker symbol
      </label>
      <span className="bt-pill">
        <span className="bt-pill-ic" aria-hidden="true">
          <Search size={18} strokeWidth={2.2} />
        </span>
        <input id="chart-symbol" className="in" name="symbol" autoComplete="off" aria-label="Symbol" value={value} onChange={(e) => setValue(e.target.value)} />
        <button type="submit" className="btn p" aria-label="View chart" title="View chart">
          <ArrowUpRight size={18} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </span>
    </form>
  )
}

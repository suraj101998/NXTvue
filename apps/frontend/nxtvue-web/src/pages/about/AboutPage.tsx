import { lazy, Suspense, useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { Target, Zap, Shield, Brain, Lightbulb, ArrowRight, ArrowDown, Check } from 'lucide-react'
import './about.css'

const NovaRobotCanvas = lazy(() => import('./NovaRobotCanvas'))

const stats = [
  { value: '15,000+', label: 'Assets Analyzed' },
  { value: '47', label: 'Quant Models' },
  { value: '200+', label: 'Institutional Clients' },
  { value: '12', label: 'Countries' },
]

const values = [
  {
    icon: Lightbulb,
    kicker: 'Interpret',
    title: 'Intelligence Over Data',
    desc: "We don't just show metrics, we interpret them. Every number has a narrative and every metric has a meaning you can act on.",
    proof: 'Every metric ships with a plain-English reading',
  },
  {
    icon: Target,
    kicker: 'Measure',
    title: 'Quantitative Rigor',
    desc: 'Institutional-grade risk models, factor analysis and scenario analyzers sit behind every recommendation.',
    proof: '47 models, one consistent method',
  },
  {
    icon: Brain,
    kicker: 'Explain',
    title: 'AI That Explains',
    desc: 'Not a chatbot, an analyst. NXTvue AI reads your portfolio the way a seasoned investment professional would.',
    proof: 'Answers cite the numbers behind them',
  },
  {
    icon: Shield,
    kicker: 'Verify',
    title: 'Trust Through Transparency',
    desc: 'No black boxes. Every calculation is traceable and every assumption is documented, so trust is earned, not asked for.',
    proof: 'Full audit trail on every figure',
  },
]

const approach = [
  {
    icon: Brain,
    step: 'Step 1',
    kicker: 'Calculate',
    badge: 'Python',
    title: 'Quantitative Analyzer',
    desc: 'Risk models, factor analysis, regime detection and scenario analyzers, all built in Python with institutional rigor.',
    features: ['Sharpe, Sortino, VaR, CVaR', 'Factor models & regression', 'Monte Carlo simulations', 'Regime detection'],
  },
  {
    icon: Zap,
    step: 'Step 2',
    kicker: 'Interpret',
    badge: 'AI',
    title: 'AI Interpretation',
    desc: 'NXTvue AI analyzes your portfolio like an analyst: what happened, why it matters, and what to watch next.',
    features: ['Contextual narratives', 'Risk explanations', 'Scenario interpretations', 'Actionable insights'],
  },
  {
    icon: Shield,
    step: 'Step 3',
    kicker: 'Verify',
    badge: 'Audit',
    title: 'Trust & Transparency',
    desc: 'Every number is traceable and every assumption documented. You always know how we reached a conclusion.',
    features: ['Calculation audit trail', 'Data source attribution', 'Methodology docs', 'Confidence scores'],
  },
]

const delay = (n: number) => ({ '--d': n }) as CSSProperties

const prompts = [
  "Explain my portfolio's downside risk.",
  'Run a Monte Carlo on my holdings.',
  'Why did my Sharpe ratio drop this month?',
  'What is the market regime on NIFTY today?',
]

/** Types each prompt, holds, deletes it, then moves on. Shows a static line for reduced motion. */
function useTyped(list: string[]) {
  const [state, setState] = useState({ i: 0, n: 0 })
  const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  useEffect(() => {
    if (reduced) return
    let n = 0
    let i = 0
    let t: number
    const step = (mode: 'type' | 'hold' | 'del') => {
      const full = list[i].length
      if (mode === 'type') {
        n++
        setState({ i, n })
        t = window.setTimeout(() => step(n >= full ? 'hold' : 'type'), n >= full ? 0 : 38)
      } else if (mode === 'hold') {
        t = window.setTimeout(() => step('del'), 2600)
      } else {
        n = Math.max(0, n - 2)
        setState({ i, n })
        if (n === 0) {
          i = (i + 1) % list.length
          t = window.setTimeout(() => step('type'), 250)
        } else t = window.setTimeout(() => step('del'), 14)
      }
    }
    t = window.setTimeout(() => step('type'), 700)
    return () => window.clearTimeout(t)
  }, [list, reduced])

  return reduced
    ? { text: list[0], next: list[1], caret: false }
    : { text: list[state.i].slice(0, state.n), next: list[(state.i + 1) % list.length], caret: true }
}

export function AboutPage() {
  const typed = useTyped(prompts)

  return (
    <div className="ab">
      {/* One fixed canvas behind the whole page: the robot turns toward you as you scroll */}
      <Suspense fallback={null}>
        <NovaRobotCanvas />
      </Suspense>

      {/* Hero: full-bleed 3D robot with the Chainmind layout */}
      <section className="ab-hero" aria-labelledby="ab-title">
        <div className="ab-guides" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>

        <div className="ab-prompt ab-in" style={delay(2)} aria-hidden="true">
          <span className="ab-prompt-tab">&ldquo;</span>
          <div className="ab-prompt-box">
            {typed.text}
            {typed.caret && <span className="ab-caret" />}
          </div>
          <div className="ab-prompt-next">{typed.next}</div>
        </div>

        <ul className="ab-feats ab-in" style={delay(3)}>
          <li><span>Portfolio Analysis</span></li>
          <li><span>Risk Models</span></li>
          <li><span>AI Interpretation</span></li>
          <li><span>And Much More</span></li>
        </ul>

        <div className="ab-hero-title ab-in" style={delay(1)}>
          <span className="ab-eyebrow ab-mono">
            <i aria-hidden="true" />
            Investment Intelligence Platform
          </span>
          <h1 id="ab-title" className="ab-h1">
            <span className="ab-kicker">Building the future of</span>
            <span className="ab-line ab-line--cut">Investment</span>
            <span className="ab-line"><span className="ab-serif">Intelligence</span></span>
          </h1>
        </div>

        <div className="ab-hero-sub ab-in" style={delay(4)}>
          <p className="ab-lede">
            Bridging institutional quantitative finance with modern AI to create investment intelligence that's
            powerful underneath, simple on the surface. NXTvue transforms complex financial data into clear,
            actionable insights.
          </p>
          <div className="ab-actions">
            <Link to="/dashboard" className="ab-btn ab-btn--solid">
              Explore Platform
              <span className="ab-btn-arrow" aria-hidden="true">
                <ArrowRight size={16} />
              </span>
            </Link>
            <a href="#approach" className="ab-btn ab-btn--line">
              Read Our Story
              <ArrowDown size={16} aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      <div className="ab-strip">
        <div className="ab-wrap">
          <dl className="ab-stats">
            {stats.map((s) => (
              <div className="ab-stat" key={s.label}>
                <dd>{s.value}</dd>
                <dt>{s.label}</dt>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* Values */}
      <section id="values" className="ab-section">
        <div className="ab-wrap">
          <div className="ab-head">
            <div>
              <span className="ab-tag">Our Principles</span>
              <h2 className="ab-h2">What We Believe</h2>
            </div>
            <p>Four principles that guide every decision we make.</p>
          </div>
          <div className="ab-grid-4">
            {values.map((v) => (
              <article className="ab-card ab-card--value" key={v.title}>
                <v.icon className="ab-mark" size={168} strokeWidth={1} aria-hidden="true" />
                <header className="ab-card-top">
                  <span className="ab-icon">
                    <v.icon size={22} aria-hidden="true" />
                  </span>
                  <span className="ab-kick">{v.kicker}</span>
                </header>
                <h3>{v.title}</h3>
                <p>{v.desc}</p>
                <footer className="ab-proof">
                  <Check size={15} strokeWidth={2.6} aria-hidden="true" />
                  {v.proof}
                </footer>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Approach */}
      <section id="approach" className="ab-section">
        <div className="ab-wrap">
          <div className="ab-head">
            <div>
              <span className="ab-tag">Our Methodology</span>
              <h2 className="ab-h2">How We Build Intelligence</h2>
            </div>
            <p>Python calculates. AI interprets. This principle guides everything.</p>
          </div>
          <div className="ab-grid-3">
            {approach.map((a) => (
              <article className="ab-card ab-card--step" key={a.title}>
                <a.icon className="ab-mark" size={168} strokeWidth={1} aria-hidden="true" />
                <header className="ab-card-top">
                  <span className="ab-icon">
                    <a.icon size={22} aria-hidden="true" />
                  </span>
                  <span className="ab-kick">
                    {a.step}
                    <b aria-hidden="true">/</b>
                    {a.kicker}
                  </span>
                  <span className="ab-badge">{a.badge}</span>
                </header>
                <h3>{a.title}</h3>
                <p>{a.desc}</p>
                <ul className="ab-chips">
                  {a.features.map((f) => (
                    <li key={f}>
                      <Check size={13} strokeWidth={2.8} aria-hidden="true" />
                      {f}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}

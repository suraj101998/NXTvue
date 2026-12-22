// ─── Login Page ────────────────────────────────────────────────────────────────

import { useCallback, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { ChartCandlestick, ChartPie, HandCoins, Landmark } from 'lucide-react'
import nseLogo from '@/assets/partners/nse.svg'
import bseLogo from '@/assets/partners/bse.svg'
import yahooLogo from '@/assets/partners/yahoo-finance.svg'
import bondscannerLogo from '@/assets/partners/bondscanner.svg'
import indmoneyLogo from '@/assets/partners/indmoney.png'
import { Logo } from '@/components/brand/Logo'
import { useAuth } from '@/auth/AuthContext'
import '@/components/layout/siteChrome.css'
import './login.css'

type Mode = 'login' | 'signup'

// `h` is the logo height (scaled by --u in CSS), tuned so every mark has similar visual weight.
const PARTNERS = [
  { name: 'NSE', logo: nseLogo, h: 30, tag: 'India', role: 'National Stock Exchange', sub: 'Equities, ETFs & Nifty indices' },
  { name: 'BSE', logo: bseLogo, h: 30, tag: 'India', role: 'Bombay Stock Exchange', sub: 'Listed securities & Sensex' },
  { name: 'Yahoo Finance', logo: yahooLogo, h: 15, tag: 'Global', role: 'US stocks & ETFs', sub: 'Quotes, charts & fundamentals' },
  { name: 'BondScanner', logo: bondscannerLogo, h: 24, tag: 'Bonds', role: 'Corporate & govt bonds', sub: 'Yield curves & credit ratings' },
  { name: 'INDmoney', logo: indmoneyLogo, h: 28, tag: 'Global', role: 'US & mutual fund sync', sub: 'Multi-asset portfolio insights' },
]

const MARKS = [
  { label: 'US & IN Stocks', Icon: ChartCandlestick },
  { label: 'ETFs', Icon: ChartPie },
  { label: 'Mutual Funds', Icon: HandCoins },
  { label: 'Bonds', Icon: Landmark },
]

const isValidEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())

const strokeIcon = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login, loading: authLoading, error: authError } = useAuth()

  const [mode, setMode] = useState<Mode>('login')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [errors, setErrors] = useState<{ name?: boolean; email?: boolean; pw?: boolean }>({})
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')
  const toastTimer = useRef<number | undefined>(undefined)

  const from = (location.state as { from?: Location })?.from?.pathname || '/dashboard'
  const disabled = busy || authLoading
  const signup = mode === 'signup'

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 3200)
  }, [])

  const signIn = useCallback(async (e: string, n: string) => {
    setBusy(true)
    try {
      await login(e, n)
      navigate(from, { replace: true })
    } catch {
      // Error is surfaced by the auth context
    } finally {
      setBusy(false)
    }
  }, [login, navigate, from])

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const next = {
      name: signup && fullName.trim().length < 2,
      email: !isValidEmail(email),
      pw: password.length < 6,
    }
    setErrors(next)
    if (next.name || next.email || next.pw) return
    void signIn(email.trim(), signup ? fullName.trim() : email.trim().split('@')[0])
  }

  const toggleMode = () => {
    setMode(signup ? 'login' : 'signup')
    setErrors({})
  }

  const clearErrors = () => setErrors({})

  return (
    <div className="lg-root">
      <div className="lg-shell">
        {/* ───────── Brand panel ───────── */}
        <aside className="lg-brand" aria-label="About NXTvue">
          <div className="lg-inset lg-brand-top">
            <a href="#top" aria-label="NXTvue home" style={{ display: 'inline-flex' }}>
              <Logo />
            </a>
          </div>

          <div className="lg-brand-mid">
            <div className="lg-inset lg-hero">
              <h2 className="lg-hero-title">
                <span className="lg-hero-l1">Invest globally.</span>{' '}
                <span className="lg-hero-l2">Analyze with clarity.</span>
              </h2>
              <p className="lg-hero-copy">
                Stocks, ETFs, mutual funds, and bonds across US and Indian markets—Transform complex financial data into clear, actionable investment intelligence.
              </p>
            </div>

            <div className="lg-partners" aria-label="Our data and platform partners">
              <div className="lg-inset lg-partners-heading">
                <span>Ecosystem &amp; Market Data Partners</span>
              </div>
              <div className="lg-reel">
                <div className="lg-reel-track">
                  {[0, 1].map(g => (
                    <div className="lg-reel-group" key={g} aria-hidden={g === 1 || undefined}>
                      {PARTNERS.map(p => (
                        <div className="lg-pcard" key={p.name} style={{ '--h': p.h } as CSSProperties}>
                          <div className="lg-pcard-top">
                            <span className="lg-pcard-plate">
                              <img src={p.logo} alt={g === 0 ? `${p.name} logo` : ''} draggable={false} />
                            </span>
                            <span className="lg-pcard-tag">{p.tag}</span>
                          </div>
                          <div className="lg-pcard-meta">
                            <span className="lg-pcard-role">{p.role}</span>
                            <span className="lg-pcard-sub">{p.sub}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg-inset lg-trust">
              <div className="lg-trust-rule">
                <span className="lg-trust-label">Unified coverage across asset classes</span>
              </div>
              <div className="lg-marks" aria-label="Supported asset classes">
                <div className="lg-marks-row">
                  {MARKS.map(({ label, Icon }) => (
                    <span className="lg-mark" key={label}>
                      <Icon aria-hidden="true" strokeWidth={1.8} />
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="lg-inset lg-brand-bottom">
            <p className="lg-legal">© 2026 NXTvue. All rights reserved.</p>
            <nav className="lg-foot" aria-label="Legal">
              {['Terms', 'Privacy', 'Support'].map(l => (
                <button key={l} type="button" onClick={() => showToast(`${l} page is not available yet`)}>{l}</button>
              ))}
            </nav>
          </div>
        </aside>

        {/* ───────── Auth panel ───────── */}
        <main className="lg-auth" id="top">
          <div className="lg-auth-main">
            <section className="lg-panel" aria-labelledby="lg-signin-title">
              <h1 className="lg-title" id="lg-signin-title">{signup ? 'Create account' : 'Hello again!'}</h1>
              <p className="lg-sub">
                {signup ? 'Start analyzing US & Indian markets with NXTvue.' : 'Sign in to your NXTvue workspace.'}
              </p>

              <div className="lg-passkey-slot">
                <button className="lg-passkey" type="button" disabled={disabled} onClick={() => void signIn('investor@nxtvue.com', 'Investor')}>
                  <svg className="lg-passkey-icon" viewBox="0 0 24 24" {...strokeIcon} strokeWidth={1.7}>
                    <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />
                    <path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
                    <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" />
                    <path d="M2 12a10 10 0 0 1 18-6" />
                    <path d="M2 16h.01" />
                    <path d="M21.8 16c.2-2 .131-5.354 0-6" />
                    <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />
                    <path d="M8.65 22c.21-.66.45-1.32.57-2" />
                    <path d="M9 6.8a6 6 0 0 1 9 5.2v2" />
                  </svg>
                  <span className="lg-passkey-label">Unlock using a passkey</span>
                  <span className="lg-pill">Most secure</span>
                </button>
              </div>

              <div className="lg-or lg-or--top" role="separator"><span>Or use your password</span></div>

              <form className="lg-form" onSubmit={handleSubmit} noValidate>
                {signup && (
                  <div className="lg-field">
                    <label className="lg-label" htmlFor="lg-fullname">Full name</label>
                    <div className="lg-control">
                      <svg className="lg-control-icon" viewBox="0 0 24 24" {...strokeIcon}><circle cx="12" cy="8" r="4" /><path d="M4 20a8 8 0 0 1 16 0" /></svg>
                      <input
                        className={`lg-input${errors.name ? ' has-error' : ''}`} id="lg-fullname" type="text" autoComplete="name"
                        placeholder="Enter your full name" value={fullName}
                        onChange={e => { setFullName(e.target.value); clearErrors() }}
                      />
                    </div>
                    {errors.name && <div className="lg-err">Please enter your full name.</div>}
                  </div>
                )}

                <div className="lg-field">
                  <label className="lg-label" htmlFor="lg-identity">Email address</label>
                  <div className="lg-control">
                    <svg className="lg-control-icon" viewBox="0 0 24 24" {...strokeIcon}><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></svg>
                    <input
                      className={`lg-input${errors.email ? ' has-error' : ''}`} id="lg-identity" type="email" autoComplete="username"
                      placeholder="you@nxtvue.com" value={email}
                      onChange={e => { setEmail(e.target.value); clearErrors() }}
                    />
                  </div>
                  {errors.email && <div className="lg-err">Please enter a valid email address.</div>}
                </div>

                <div className="lg-field">
                  <label className="lg-label" htmlFor="lg-password">Password</label>
                  <div className="lg-control">
                    <svg className="lg-control-icon" viewBox="0 0 24 24" {...strokeIcon}><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                    <input
                      className={`lg-input${errors.pw ? ' has-error' : ''}`} id="lg-password" type={showPw ? 'text' : 'password'}
                      autoComplete={signup ? 'new-password' : 'current-password'}
                      placeholder="Enter your password" value={password}
                      onChange={e => { setPassword(e.target.value); clearErrors() }}
                    />
                    <button
                      className="lg-reveal" type="button" aria-pressed={showPw}
                      aria-label={showPw ? 'Hide password' : 'Show password'} aria-controls="lg-password"
                      onClick={() => setShowPw(s => !s)}
                    >
                      {showPw ? (
                        <svg viewBox="0 0 24 24" {...strokeIcon}>
                          <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
                          <path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
                          <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                          <path d="m2 2 20 20" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" {...strokeIcon}>
                          <path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      )}
                    </button>
                  </div>
                  {errors.pw && <div className="lg-err">Password must be at least 6 characters.</div>}
                </div>

                {!signup && (
                  <div className="lg-row">
                    <span />
                    <button className="lg-link" type="button" onClick={() => showToast('Password reset is not available yet')}>
                      Forgot password?
                    </button>
                  </div>
                )}

                {authError && <div className="lg-banner" role="alert">{authError}</div>}

                <div className="lg-cta-slot">
                  <button className="lg-cta" type="submit" disabled={disabled}>
                    {disabled ? 'Signing in…' : signup ? 'Create free account' : 'Sign in'}
                  </button>
                </div>
              </form>

              <div className="lg-or" role="separator"><span>Or continue with</span></div>

              <div className="lg-providers">
                <button className="lg-provider" type="button" disabled={disabled} onClick={() => void signIn('investor@nxtvue.com', 'Investor')}>
                  <svg className="lg-provider-mark" viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                  </svg>
                  <span>Continue with Google</span>
                </button>
                <button className="lg-provider" type="button" disabled={disabled} onClick={() => void signIn('investor@nxtvue.com', 'Investor')}>
                  <svg className="lg-provider-mark" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M16.36 12.66c.02 2.13 1.87 2.84 1.89 2.85-.02.05-.3 1.01-.98 2-.59.86-1.2 1.72-2.17 1.74-.95.02-1.26-.56-2.34-.56-1.08 0-1.42.54-2.32.58-.93.04-1.64-.93-2.24-1.78-1.22-1.76-2.15-4.97-.9-7.14.62-1.08 1.73-1.76 2.93-1.78.92-.02 1.79.62 2.35.62.56 0 1.61-.76 2.71-.65.46.02 1.76.19 2.59 1.41-.07.04-1.55.9-1.52 2.71zM14.57 6.86c.5-.6.83-1.44.74-2.27-.72.03-1.59.48-2.1 1.08-.46.53-.86 1.38-.75 2.2.8.06 1.61-.41 2.11-1.01z" />
                  </svg>
                  <span>Continue with Apple</span>
                </button>
                <button className="lg-provider" type="button" disabled={disabled} onClick={() => void signIn('investor@nxtvue.com', 'Investor')}>
                  <svg className="lg-provider-mark" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.16c-3.34.73-4.04-1.42-4.04-1.42-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.08 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.49.99.11-.78.42-1.3.76-1.6-2.66-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.24 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.63-5.48 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.69.83.58A12 12 0 0 0 12 .5z" />
                  </svg>
                  <span>Continue with GitHub</span>
                </button>
              </div>

              <p className="lg-switch">
                <span>{signup ? 'Already have an account? ' : 'No NXTvue account yet? '}</span>
                <button type="button" onClick={toggleMode}>{signup ? 'Sign in' : 'Create a free account'}</button>
              </p>
            </section>
          </div>
        </main>
      </div>

      <div className={`lg-toast${toast ? ' show' : ''}`} role="status" aria-live="polite">{toast}</div>
    </div>
  )
}

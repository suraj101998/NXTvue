import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { buildApiUrl } from '@/api/config'

type GateState = 'checking' | 'open' | 'locked'

/**
 * Asks the backend whether it needs an access key (APP_ACCESS_KEY). Local development has none,
 * so the gate opens straight away and the app renders as before.
 */
export function AccessGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GateState>('checking')
  const [key, setKey] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch(buildApiUrl('/api/v1/gate/status'), { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : { required: false, ok: true }))
      .then((s: { ok: boolean }) => setState(s.ok ? 'open' : 'locked'))
      .catch(() => setState('open'))
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const r = await fetch(buildApiUrl('/api/v1/gate/login'), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key }),
    })
    if (r.ok) setState('open')
    else setError('Wrong access key')
  }

  if (state === 'open') return <>{children}</>
  if (state === 'checking') return null

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-6">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 flex flex-col gap-4">
        <h1 className="text-xl font-semibold text-slate-900 m-0">NXTvue is private</h1>
        <p className="text-sm text-slate-500 m-0">Enter the access key to continue.</p>
        <input
          type="password"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          autoFocus
          required
          aria-label="Access key"
          className="w-full rounded-xl border border-slate-300 px-4 py-3 text-[14.5px]"
        />
        {error && <div className="text-sm text-red-700">{error}</div>}
        <button type="submit" className="rounded-xl bg-blue-600 py-3 text-white font-semibold">Unlock</button>
      </form>
    </div>
  )
}

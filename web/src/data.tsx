import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { decryptBundle, UnlockError } from './crypto'
import type { Bundle } from './types'

export type Mode = 'local' | 'pages'
type State =
  | { status: 'loading' }
  | { status: 'locked'; error?: string; missing?: boolean }
  | { status: 'ready'; mode: Mode; bundle: Bundle }

const PASS_KEY = 'tri.passphrase'

function storedPass(): string | null {
  try { return localStorage.getItem(PASS_KEY) } catch { return null }
}
export function forgetPass() {
  try { localStorage.removeItem(PASS_KEY) } catch { /* ignore */ }
}

/** Local server first; otherwise the encrypted file published to GitHub Pages. */
export async function loadBundle(pass?: string): Promise<{ mode: Mode; bundle: Bundle }> {
  try {
    const r = await fetch('api/bundle')
    if (r.ok && r.headers.get('content-type')?.includes('json')) return { mode: 'local', bundle: await r.json() }
  } catch { /* not running locally */ }
  const r = await fetch('data.enc')
  if (!r.ok) throw new UnlockError('No published data found yet. Run `python -m tri publish` and push.')
  if (!pass) throw new UnlockError('')
  return { mode: 'pages', bundle: (await decryptBundle(await r.arrayBuffer(), pass)) as Bundle }
}

interface Ctx {
  mode: Mode
  bundle: Bundle
  refresh: () => Promise<void>
}
const DataContext = createContext<Ctx | null>(null)

export function useData(): Ctx {
  const c = useContext(DataContext)
  if (!c) throw new Error('useData outside provider')
  return c
}

export function DataProvider({ children, locked }: { children: ReactNode; locked: (p: { error?: string; missing?: boolean; unlock: (pass: string, remember: boolean) => void }) => ReactNode }) {
  const [state, setState] = useState<State>({ status: 'loading' })

  const load = useCallback(async (pass?: string, remember = false) => {
    try {
      const { mode, bundle } = await loadBundle(pass ?? storedPass() ?? undefined)
      if (mode === 'pages' && pass && remember) {
        try { localStorage.setItem(PASS_KEY, pass) } catch { /* ignore */ }
      }
      setState({ status: 'ready', mode, bundle })
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (pass === undefined) forgetPass() // a stored passphrase that no longer works
      setState({ status: 'locked', error: pass === undefined && !msg.startsWith('No published') ? undefined : msg, missing: msg.startsWith('No published') })
    }
  }, [])

  useEffect(() => { void load() }, [load])

  if (state.status === 'loading') return <div className="center muted">Loading…</div>
  if (state.status === 'locked') return <>{locked({ error: state.error, missing: state.missing, unlock: (p, r) => void load(p, r) })}</>
  return (
    <DataContext.Provider value={{ mode: state.mode, bundle: state.bundle, refresh: () => load() }}>
      {children}
    </DataContext.Provider>
  )
}

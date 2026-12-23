import { useState } from 'react'
import { api } from '../api'
import { forgetPass, useData } from '../data'
import type { HomeBase } from '../types'
import { locate } from '../locate'
import { searchPlace, type Place } from '../routes/overpass'

export const ORS_KEY = 'tri.orsKey'
export function getOrsKey(): string {
  try { return localStorage.getItem(ORS_KEY) ?? '' } catch { return '' }
}

export default function Settings() {
  const { bundle: b, mode, refresh } = useData()
  const s = b.settings
  const [maxHr, setMaxHr] = useState(String(s.max_hr ?? ''))
  const [restHr, setRestHr] = useState(String(s.rest_hr ?? ''))
  const [bases, setBases] = useState<HomeBase[]>(s.home_bases ?? [])
  const [ors, setOrs] = useState(getOrsKey())
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [find, setFind] = useState<{ i: number; q: string; results: Place[] } | null>(null)

  async function saveProfile() {
    setMsg('')
    try {
      await api.saveSettings({
        max_hr: maxHr ? Number(maxHr) : null, rest_hr: restHr ? Number(restHr) : null,
        home_bases: bases.filter((x) => x.name && Number.isFinite(x.lat) && Number.isFinite(x.lon)),
      })
      await refresh()
      setMsg('Saved.')
    } catch (e) { setMsg((e as Error).message) }
  }
  async function sync() {
    setBusy(true); setMsg('Syncing with Garmin…')
    try {
      const r = await api.sync()
      await refresh()
      setMsg(`Synced ${r.written} activities.`)
    } catch (e) { setMsg(`${(e as Error).message}. Try \`python -m tri sync\` in a terminal (it can ask for your MFA code).`) }
    setBusy(false)
  }
  function setCoords(i: number, lat: number, lon: number) {
    setBases((bs) => bs.map((x, j) => (j === i ? { ...x, lat: +lat.toFixed(5), lon: +lon.toFixed(5) } : x)))
  }
  async function useLocation(i: number) {
    setMsg('Finding your location…')
    try { const p = await locate(); setCoords(i, p.lat, p.lon); setMsg('Got it. Press Save to keep it.') }
    catch (e) { setMsg((e as Error).message) }
  }
  async function findPlace(e: React.FormEvent) {
    e.preventDefault()
    if (!find?.q.trim()) return
    try {
      const results = await searchPlace(find.q)
      setFind({ ...find, results })
      setMsg(results.length ? '' : 'No places found. Try a street and town, e.g. "Main Rd, Langebaan".')
    } catch (err) { setMsg((err as Error).message) }
  }
  function saveOrs(v: string) {
    setOrs(v)
    try { localStorage.setItem(ORS_KEY, v) } catch { /* ignore */ }
  }
  const local = mode === 'local'

  return (
    <div className="stack">
      <h1>Settings</h1>
      {local && (
        <section className="card stack">
          <h2>Garmin</h2>
          <div className="row">
            <button className="primary" disabled={busy} onClick={sync}>Sync now</button>
            <span className="small muted">Last sync: {s.last_sync ? new Date(s.last_sync).toLocaleString() : 'never'}</span>
          </div>
        </section>
      )}
      <section className="card stack">
        <h2>Athlete</h2>
        <p className="small muted" style={{ margin: 0 }}>Heart rates make training load more accurate. Without them, load is estimated from time and sport.</p>
        <div className="form-grid">
          <label>Max heart rate<input inputMode="numeric" value={maxHr} disabled={!local} onChange={(e) => setMaxHr(e.target.value)} /></label>
          <label>Resting heart rate<input inputMode="numeric" value={restHr} disabled={!local} onChange={(e) => setRestHr(e.target.value)} /></label>
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          Updated from Garmin on every sync (resting: 7-day average; max: your Garmin heart-rate zone setting).
          To change max heart rate for good, change it in Garmin Connect → Heart Rate Zones.
          {s.lthr ? ` Threshold heart rate from Garmin: ${s.lthr} bpm.` : ''}
        </p>
        <h3>Home bases</h3>
        <p className="small muted" style={{ margin: 0 }}>Route start points. Track ends near these are trimmed before publishing.</p>
        {bases.map((x, i) => (
          <div key={i} className="form-grid">
            <label>Name<input value={x.name} disabled={!local} onChange={(e) => setBases(bases.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)))} /></label>
            <label>Latitude<input value={x.lat} disabled={!local} onChange={(e) => setBases(bases.map((y, j) => (j === i ? { ...y, lat: Number(e.target.value) } : y)))} /></label>
            <label>Longitude<input value={x.lon} disabled={!local} onChange={(e) => setBases(bases.map((y, j) => (j === i ? { ...y, lon: Number(e.target.value) } : y)))} /></label>
            {local && <div className="row" style={{ alignSelf: 'end' }}>
              <button onClick={() => setFind({ i, q: '', results: [] })}>Search a place</button>
              <button onClick={() => useLocation(i)}>Use my location</button>
              <button className="danger" onClick={() => setBases(bases.filter((_, j) => j !== i))}>Remove</button>
            </div>}
            {find?.i === i && (
              <div style={{ gridColumn: '1 / -1' }}>
                <form className="row" onSubmit={findPlace}>
                  <input autoFocus style={{ flex: 1, minWidth: 180 }} placeholder="Address, street, town…" value={find.q}
                    onChange={(e) => setFind({ ...find, q: e.target.value })} />
                  <button type="submit">Search</button>
                  <button type="button" onClick={() => setFind(null)}>Cancel</button>
                </form>
                {find.results.map((r) => (
                  <button key={r.name} className="list-item" style={{ width: '100%', border: 0, textAlign: 'left' }}
                    onClick={() => { setCoords(i, r.lat, r.lon); setFind(null); setMsg(`Set to ${r.name.split(',').slice(0, 2).join(',')}. Press Save to keep it.`) }}>{r.name}</button>
                ))}
              </div>
            )}
          </div>
        ))}
        {local && <div className="row">
          <button onClick={() => setBases([...bases, { name: bases.length ? 'Travel' : 'Home', lat: NaN, lon: NaN }])}>Add home base</button>
          <button className="primary" onClick={saveProfile}>Save</button>
        </div>}
      </section>
      <section className="card stack">
        <h2>Route planning</h2>
        <label>OpenRouteService API key (free at account.heigit.org; stays in this browser only)
          <input type="password" value={ors} onChange={(e) => saveOrs(e.target.value)} placeholder="paste key" /></label>
      </section>
      {mode === 'pages' && (
        <section className="card">
          <h2>This device</h2>
          <button onClick={() => { forgetPass(); location.reload() }}>Forget passphrase and lock</button>
        </section>
      )}
      {msg && <div className="card small">{msg}</div>}
    </div>
  )
}

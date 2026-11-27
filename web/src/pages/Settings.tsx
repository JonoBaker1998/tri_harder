import { useState } from 'react'
import { api } from '../api'
import { forgetPass, useData } from '../data'
import type { HomeBase } from '../types'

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
  function useLocation(i: number) {
    navigator.geolocation?.getCurrentPosition(
      (p) => setBases(bases.map((x, j) => (j === i ? { ...x, lat: +p.coords.latitude.toFixed(5), lon: +p.coords.longitude.toFixed(5) } : x))),
      () => setMsg('Could not get your location.'),
    )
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
              <button onClick={() => useLocation(i)}>Use my location</button>
              <button className="danger" onClick={() => setBases(bases.filter((_, j) => j !== i))}>Remove</button>
            </div>}
          </div>
        ))}
        {local && <div className="row">
          <button onClick={() => setBases([...bases, { name: bases.length ? 'Travel' : 'Home', lat: NaN, lon: NaN }])}>Add home base</button>
          <button className="primary" onClick={saveProfile}>Save</button>
        </div>}
      </section>
      <section className="card stack">
        <h2>Route planning</h2>
        <label>OpenRouteService API key (free at openrouteservice.org — stays in this browser only)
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

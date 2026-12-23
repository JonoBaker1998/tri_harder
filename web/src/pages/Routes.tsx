import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip as LTooltip, useMap, useMapEvents } from 'react-leaflet'
import type { LatLngTuple } from 'leaflet'
import { useData } from '../data'
import { api } from '../api'
import { Empty } from '../components/bits'
import { OSM_ATTR, OSM_TILES } from '../components/TrackMap'
import { getOrsKey } from './Settings'
import { locate } from '../locate'
import type { LatLon } from '../routes/geo'
import { filterByLength, pickWaypointSets } from '../routes/generate'
import { downloadGpx } from '../routes/gpx'
import { loopLabel, overlapRatio, rankLoops } from '../routes/overlap'
import { elevationProfile } from '../routes/elevation'
import { ElevationChart } from '../charts/Charts'
import { roundTrip, viaPoints, type RouteResult, type RouteSport } from '../routes/ors'
import { findPois, searchPlace, type Place, type Poi } from '../routes/overpass'

interface Candidate { id: string; label: string; kind: 'loop' | 'discovery'; route: RouteResult; pois: Poi[]; overlap: number }

const RANGES: Record<RouteSport, [number, number, number]> = { run: [3, 30, 10], road: [15, 150, 50], gravel: [10, 100, 35] }
const COLORS = ['#0f6e78', '#d9692a', '#8a64c9', '#2a7fc1', '#c8453b', '#2f9a5e']

function ClickToSet({ onPick, enabled }: { onPick: (p: LatLon) => void; enabled: boolean }) {
  useMapEvents({ click: (e) => { if (enabled) onPick({ lat: +e.latlng.lat.toFixed(5), lon: +e.latlng.lng.toFixed(5) }) } })
  return null
}
function FlyTo({ to, bounds }: { to: LatLon | null; bounds: LatLngTuple[] | null }) {
  const map = useMap()
  useEffect(() => {
    if (bounds && bounds.length > 1) map.fitBounds(bounds, { padding: [24, 24] })
    else if (to) map.setView([to.lat, to.lon], Math.max(map.getZoom(), 13))
  }, [map, to, bounds])
  return null
}

export default function Routes() {
  const { bundle: b, mode } = useData()
  const [sent, setSent] = useState<Record<string, string>>({})
  const [sending, setSending] = useState('')
  const bases = b.settings.home_bases ?? []
  const [start, setStart] = useState<LatLon | null>(bases[0] ? { lat: bases[0].lat, lon: bases[0].lon } : null)
  const [startName, setStartName] = useState(bases[0]?.name ?? '')
  const [sport, setSport] = useState<RouteSport>('run')
  const [km, setKm] = useState(RANGES.run[2])
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Place[]>([])
  const [cands, setCands] = useState<Candidate[]>([])
  const [selected, setSelected] = useState(0)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [moving, setMoving] = useState(false)
  const [hover, setHover] = useState<number | null>(null)
  const key = getOrsKey()

  const sel = cands[selected]
  const bounds = useMemo(() => (sel ? sel.route.coords.map(([la, lo]) => [la, lo] as LatLngTuple) : null), [sel])
  const profile = useMemo(() => (sel ? elevationProfile(sel.route.coords) : []), [sel])
  const hoverPt = hover != null ? profile[hover] : undefined
  const canMoveStart = !cands.length || moving

  function changeSport(s: RouteSport) { setSport(s); setKm(RANGES[s][2]) }
  function pickStart(p: LatLon, name = 'Dropped pin') { setStart(p); setStartName(name); setCands([]); setResults([]); setMoving(false); setHover(null) }

  async function search(e: React.FormEvent) {
    e.preventDefault()
    if (!query.trim()) return
    setMsg('')
    try {
      const r = await searchPlace(query)
      setResults(r)
      if (!r.length) setMsg('No places found.')
    } catch (err) { setMsg((err as Error).message) }
  }

  async function generate() {
    if (!start || !key) return
    setBusy(true); setMsg('Finding loops…'); setCands([])
    const target = km * 1000
    const out: Candidate[] = []
    const loops = Promise.allSettled([1, 2, 3, 4, 5, 6, 7].map((seed) => roundTrip(start, sport, target, seed, key)))
    let discovery: Promise<PromiseSettledResult<Candidate>[]> = Promise.resolve([])
    try {
      const pois = await findPois(start, 0.4 * target)
      const sets = pickWaypointSets(start, pois, target, 3)
      discovery = Promise.allSettled(sets.map(async (set, i) => ({
        id: `d${i}`, label: `Via ${set.map((p) => p.name).join(' & ')}`, kind: 'discovery' as const,
        route: await viaPoints([start, ...set, start], sport, key), pois: set, overlap: 0,
      })))
    } catch (err) { setMsg((err as Error).message) }
    const loopsOk: Candidate[] = []
    ;(await loops).forEach((r, i) => {
      if (r.status === 'fulfilled') loopsOk.push({ id: `l${i}`, label: '', kind: 'loop', route: r.value, pois: [], overlap: overlapRatio(r.value.coords) })
      else setMsg((r.reason as Error).message)
    })
    rankLoops(loopsOk, 3).forEach((c, i) => out.push({ ...c, label: `Loop ${i + 1}` }))
    const disc = (await discovery).flatMap((r) => (r.status === 'fulfilled' ? [{ ...r.value, overlap: overlapRatio(r.value.route.coords) }] : []))
    const kept = rankLoops(disc.filter((c) => filterByLength([c.route], target).length), 3)
    out.push(...kept)
    setCands(out)
    setSelected(0)
    setBusy(false)
    if (out.length) setMsg(out.every((c) => c.overlap > 0.2) ? 'No clean loop here: showing the least doubled-back options. Try a different start point or distance.' : disc.length > kept.length ? `${disc.length - kept.length} discovery loop(s) skipped: too far off ${km} km or too much doubling back.` : '')
    else setMsg((m) => m || 'No routes found. Try another distance or start point.')
  }

  async function sendCourse(c: Candidate) {
    setSending(c.id); setMsg('')
    const name = `${startName || 'Route'} ${sport === 'run' ? 'run' : 'ride'} ${(c.route.distanceM / 1000).toFixed(0)} km (${c.label})`
    try {
      const r = await api.sendCourse(name, sport, c.route.coords)
      setSent((x) => ({ ...x, [c.id]: r.url }))
      setMsg(`Sent “${name}” to Garmin Connect. On your phone, open it under Courses and tap Send to Device.`)
    } catch (e) { setMsg((e as Error).message) }
    setSending('')
  }

  const [min, max] = RANGES[sport]
  return (
    <div className="stack">
      <h1>Routes</h1>
      {!key && <div className="card">Route planning needs a free OpenRouteService key. Add it in <Link to="/settings">Settings</Link>.</div>}
      <section className="card stack">
        <div className="form-grid">
          <label>Start
            <select value={startName} onChange={(e) => { const h = bases.find((x) => x.name === e.target.value); if (h) pickStart({ lat: h.lat, lon: h.lon }, h.name) }}>
              {!bases.some((x) => x.name === startName) && <option value={startName}>{startName || 'Choose…'}</option>}
              {bases.map((h) => <option key={h.name} value={h.name}>{h.name}</option>)}
            </select></label>
          <label>Sport
            <select value={sport} onChange={(e) => changeSport(e.target.value as RouteSport)}>
              <option value="run">Run</option><option value="road">Road bike</option><option value="gravel">Gravel / MTB</option>
            </select></label>
          <label>Distance: {km} km<input type="range" min={min} max={max} value={km} onChange={(e) => setKm(+e.target.value)} /></label>
        </div>
        <form className="row" onSubmit={search}>
          <input style={{ flex: 1, minWidth: 180 }} placeholder="Search a place: hotel, street, city…" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button type="submit">Search</button>
          <button type="button" onClick={() => { setMsg('Finding your location…'); locate().then((p) => { setMsg(''); pickStart(p, 'My location') }, (e: Error) => setMsg(e.message)) }}>Use my location</button>
        </form>
        {results.length > 0 && <div>{results.map((r) => (
          <button key={r.name} className="list-item" style={{ width: '100%', border: 0, textAlign: 'left' }} onClick={() => pickStart(r, r.name.split(',')[0])}>{r.name}</button>
        ))}</div>}
        <div className="row">
          <button className="primary" disabled={!start || !key || busy} onClick={generate}>{busy ? 'Working…' : 'Suggest loops'}</button>
          <span className="small muted">{start ? `From ${startName}${cands.length ? '' : ' · or click the map to move the start'}` : 'Pick a start, or click the map'}</span>
        </div>
        {msg && <div className="small">{msg}</div>}
      </section>

      <MapContainer className="map" style={{ height: 460 }} center={start ? [start.lat, start.lon] : [51.5, 0]} zoom={start ? 13 : 4}>
        <TileLayer url={OSM_TILES} attribution={OSM_ATTR} />
        <ClickToSet enabled={canMoveStart} onPick={(p) => pickStart(p)} />
        <FlyTo to={start} bounds={bounds} />
        {cands.map((c, i) => i !== selected && (
          <Polyline key={c.id} positions={c.route.coords.map(([la, lo]) => [la, lo] as LatLngTuple)} pathOptions={{ color: COLORS[i % COLORS.length], weight: 3, opacity: 0.35, interactive: false }} />
        ))}
        {sel && <Polyline positions={bounds!} pathOptions={{ color: COLORS[selected % COLORS.length], weight: 5, interactive: false }} />}
        {/* Wide invisible lines on top so routes are easy to click; clicks don't reach the map. */}
        {cands.map((c, i) => i !== selected && (
          <Polyline key={`hit-${c.id}`} positions={c.route.coords.map(([la, lo]) => [la, lo] as LatLngTuple)}
            pathOptions={{ color: COLORS[i % COLORS.length], weight: 18, opacity: 0, bubblingMouseEvents: false }}
            eventHandlers={{ click: () => { setSelected(i); setHover(null) }, mouseover: (e) => e.target.setStyle({ opacity: 0.15 }), mouseout: (e) => e.target.setStyle({ opacity: 0 }) }}>
            <LTooltip sticky>{c.label}: {(c.route.distanceM / 1000).toFixed(1)} km · {loopLabel(c.overlap)}</LTooltip>
          </Polyline>
        ))}
        {hoverPt && <CircleMarker center={[hoverPt.lat, hoverPt.lon]} radius={7} pathOptions={{ color: '#fff', weight: 2, fillColor: COLORS[selected % COLORS.length], fillOpacity: 1, interactive: false }} />}
        {sel?.pois.map((p) => <CircleMarker key={p.name} center={[p.lat, p.lon]} radius={7} pathOptions={{ color: '#fff', weight: 2, fillColor: '#d39b1d', fillOpacity: 1 }}><LTooltip>{p.name}</LTooltip></CircleMarker>)}
        {start && <CircleMarker center={[start.lat, start.lon]} radius={8} pathOptions={{ color: '#fff', weight: 3, fillColor: '#0f6e78', fillOpacity: 1 }}><LTooltip>Start: {startName}</LTooltip></CircleMarker>}
      </MapContainer>
      {cands.length > 0 && (
        <div className="row small" style={{ marginTop: -8 }}>
          <span className="muted">{moving ? 'Click the map to set a new start point.' : 'Click a route on the map to select it.'}</span>
          <button onClick={() => setMoving(!moving)}>{moving ? 'Cancel' : 'Move start'}</button>
        </div>
      )}
      {sel && (
        <section className="card">
          <div className="spread"><h2 style={{ margin: 0 }}>Elevation: {sel.label}</h2>
            <span className="small muted">{(sel.route.distanceM / 1000).toFixed(1)} km · ↑ {Math.round(sel.route.ascentM)} m
              {profile.length > 1 && ` · ${Math.round(Math.min(...profile.map((p) => p.ele)))}–${Math.round(Math.max(...profile.map((p) => p.ele)))} m`}</span></div>
          <ElevationChart points={profile} color={COLORS[selected % COLORS.length]} onHover={setHover} />
        </section>
      )}

      {cands.length > 0 ? (
        <section className="card">
          <h2>Suggestions</h2>
          {cands.map((c, i) => (
            <div key={c.id} className="list-item" style={{ cursor: 'pointer', background: i === selected ? 'var(--surface-2)' : undefined }} onClick={() => { setSelected(i); setHover(null) }}>
              <span className="dot" style={{ background: COLORS[i % COLORS.length] }} />
              <div className="grow">
                <div className="title">{c.label} <span className={`pill${c.overlap < 0.05 ? ' clean' : ''}`}>{loopLabel(c.overlap)}</span></div>
                <div className="small muted">{c.kind === 'discovery' ? `Passes ${c.pois.map((p) => `${p.name} (${p.kind})`).join(', ')}` : 'Quiet loop on paths suited to your sport'}</div>
              </div>
              <div className="small" style={{ textAlign: 'right' }}>{(c.route.distanceM / 1000).toFixed(1)} km<div className="muted">↑ {Math.round(c.route.ascentM)} m</div></div>
              <button onClick={(e) => { e.stopPropagation(); downloadGpx(`${c.label} ${(c.route.distanceM / 1000).toFixed(0)}km`, c.route.coords) }}>GPX</button>
              {mode === 'local' && (sent[c.id]
                ? <a className="small" href={sent[c.id]} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>⌚ In Garmin ✓</a>
                : <button disabled={!!sending} onClick={(e) => { e.stopPropagation(); sendCourse(c) }}>{sending === c.id ? 'Sending…' : '⌚ Send to Garmin'}</button>)}
            </div>
          ))}
          <p className="small muted" style={{ marginBottom: 0 }}>⌚ Send to Garmin puts the route in Garmin Connect under Courses; then open it in the Garmin Connect app and tap Send to Device. Or download the GPX and import it yourself.</p>
        </section>
      ) : !busy && <Empty>Pick a start and distance, then press “Suggest loops”. “Via” loops route you past parks, viewpoints and landmarks — a good way to explore a new city.</Empty>}
      <p className="small muted">Routing © openrouteservice.org (HeiGIT) · places from © OpenStreetMap contributors. Strava, Garmin and Komoot popularity data isn't available through their public APIs.</p>
    </div>
  )
}

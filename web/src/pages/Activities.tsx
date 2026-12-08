import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import AddActivity from '../components/AddActivity'
import { useData } from '../data'
import { Empty, SportDot } from '../components/bits'
import Markdown from '../components/Markdown'
import TrackMap from '../components/TrackMap'
import { distance, duration, minutes, niceDate, pace, SPORT_LABEL } from '../format'
import { poolRests, timeLabel, titleIn } from '../describe'
import type { LatLngTuple } from 'leaflet'

export function Activities() {
  const { bundle: b, mode } = useData()
  const [sport, setSport] = useState('all')
  const [adding, setAdding] = useState(false)
  const list = [...b.activities]
    .filter((a) => sport === 'all' || a.sport === sport)
    .sort((x, y) => y.start.localeCompare(x.start))
  return (
    <div className="stack">
      <div className="spread">
        <h1>Activities</h1>
        <div className="row">
        {mode === 'local' && !adding && <button className="primary" onClick={() => setAdding(true)}>+ Add activity</button>}
        <select value={sport} onChange={(e) => setSport(e.target.value)} aria-label="Filter by sport">
          <option value="all">All sports</option>
          {Object.entries(SPORT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        </div>
      </div>
      {adding && <AddActivity onDone={() => setAdding(false)} />}
      <div className="card">
        {list.length ? list.map((a) => (
          <Link key={a.id} to={`/activities/${a.id}`} className="list-item">
            <SportDot sport={a.sport} />
            <div className="grow">
              <div className="title">{titleIn(b, a)}</div>
              <div className="small muted">{niceDate(a.start)}{titleIn(b, a) !== a.name ? ` · ${a.name}` : ''}{b.notes[a.id] ? ' · coach note' : ''}</div>
            </div>
            <div className="small" style={{ textAlign: 'right' }}>
              <div>{distance(a.distance_m)} · {timeLabel(a)}</div>
              <div className="muted">{pace(a.avg_speed_mps, a.sport)}{a.avg_hr ? ` · ${Math.round(a.avg_hr)} bpm` : ''}</div>
            </div>
          </Link>
        )) : <Empty>No activities{sport !== 'all' ? ' for this sport' : ''} yet.</Empty>}
      </div>
    </div>
  )
}

export function ActivityDetail() {
  const { id } = useParams()
  const { bundle: b, mode, refresh } = useData()
  const navigate = useNavigate()
  const a = b.activities.find((x) => x.id === id)
  if (!a) return <Empty>Activity not found. <Link to="/activities">Back to activities</Link></Empty>
  const sessionId = Object.entries(b.metrics.sessions).find(([, v]) => v.activity_id === a.id)?.[0]
  const session = b.plan.sessions.find((s) => s.id === sessionId)
  const stats: [string, string][] = [
    ['Distance', distance(a.distance_m)],
    ...(poolRests(a) && a.moving_s
      ? [['Swim time', duration(a.moving_s)], ['Pool time', duration(a.duration_s)]] as [string, string][]
      : [['Time', duration(a.duration_s)]] as [string, string][]),
    [a.sport === 'bike' ? 'Avg speed' : 'Avg pace', pace(a.avg_speed_mps, a.sport)],
    ['Avg HR', a.avg_hr ? `${Math.round(a.avg_hr)} bpm` : '—'],
    ['Max HR', a.max_hr ? `${Math.round(a.max_hr)} bpm` : '—'],
    ['Elevation', a.elevation_gain_m != null ? `${Math.round(a.elevation_gain_m)} m` : '—'],
  ]
  async function remove() {
    if (!a || !window.confirm('Delete this manually added activity?')) return
    try {
      await api.deleteActivity(a.id)
      await refresh()
      navigate('/activities')
    } catch (err) {
      window.alert((err as Error).message)
    }
  }
  if (a.avg_power_w) stats.push(['Avg power', `${Math.round(a.avg_power_w)} W`])
  return (
    <div className="stack">
      <div className="spread">
        <Link to="/activities" className="small">← Activities</Link>
        {a.source === 'manual' && mode === 'local' && <button className="danger" onClick={remove}>Delete</button>}
      </div>
      <h1 className="row"><SportDot sport={a.sport} /> {titleIn(b, a)}</h1>
      <div className="muted">{niceDate(a.start)} · {a.start.slice(11, 16)} · {SPORT_LABEL[a.sport]} · {a.name} ({a.source === 'manual' ? 'added manually' : `from ${a.source}`})</div>
      <div className="card stats">
        {stats.map(([k, v]) => <div key={k} className="stat"><div className="v">{v}</div><div className="k">{k}</div></div>)}
      </div>
      {a.polyline.length > 1 && <TrackMap lines={[a.polyline as LatLngTuple[]]} />}
      <div className="grid">
        <section className="card">
          <h2>Planned session</h2>
          {session ? (
            <div>
              <strong>{session.title}</strong> <span className="pill">{b.metrics.sessions[session.id].status}</span>
              <div className="small muted">{minutes(session.duration_min)} planned · {session.type}</div>
              {session.description && <p className="small">{session.description}</p>}
            </div>
          ) : <Empty>Not matched to a planned session (extra training).</Empty>}
        </section>
        <section className="card">
          <h2>Coach note</h2>
          {b.notes[a.id] ? <Markdown text={b.notes[a.id]} />
            : <Empty>No note yet. In Claude Code: <code>/activity-note {a.id}</code></Empty>}
        </section>
      </div>
      {a.laps.length > 0 && (
        <section className="card table-wrap">
          <h2>Laps</h2>
          <table>
            <thead><tr><th>#</th>{Object.keys(a.laps[0]).map((k) => <th key={k}>{k.replace(/_/g, ' ')}</th>)}</tr></thead>
            <tbody>{a.laps.map((l, i) => <tr key={i}><td>{i + 1}</td>{Object.values(l).map((v, j) => <td key={j}>{String(v ?? '—')}</td>)}</tr>)}</tbody>
          </table>
        </section>
      )}
    </div>
  )
}

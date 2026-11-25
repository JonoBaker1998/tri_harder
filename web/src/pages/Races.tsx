import { useState } from 'react'
import { useData } from '../data'
import { api } from '../api'
import { Countdown, Empty } from '../components/bits'
import { niceDate } from '../format'
import type { Race } from '../types'
import { upcomingRaces } from './Today'

const blank = (): Race => ({
  id: `race-${Date.now()}`, name: '', date: '', location: '', distance: '', priority: 'B', url: '', notes: '', date_confirmed: true,
})

export default function Races() {
  const { bundle: b, mode, refresh } = useData()
  const [editing, setEditing] = useState<Race | null>(null)
  const [error, setError] = useState('')
  const upcoming = upcomingRaces(b.races, b.today) as Race[]
  const past = b.races.filter((r) => r.date < b.today).sort((x, y) => y.date.localeCompare(x.date))

  async function save(next: Race[]) {
    setError('')
    try {
      await api.saveRaces(next)
      setEditing(null)
      await refresh()
    } catch (e) { setError((e as Error).message) }
  }
  function submit() {
    if (!editing?.name || !editing.date) return setError('Name and date are required.')
    let next = b.races.filter((r) => r.id !== editing.id).concat(editing)
    if (editing.priority === 'A') next = next.map((r) => (r.id !== editing.id && r.priority === 'A' ? { ...r, priority: 'B' } : r))
    void save(next)
  }

  return (
    <div className="stack">
      <div className="spread">
        <h1>Races</h1>
        {mode === 'local' && !editing && <button className="primary" onClick={() => setEditing(blank())}>Add race</button>}
      </div>
      {editing && (
        <section className="card stack">
          <h2>{b.races.some((r) => r.id === editing.id) ? 'Edit race' : 'New race'}</h2>
          <div className="form-grid">
            <label>Name<input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></label>
            <label>Date<input type="date" value={editing.date} onChange={(e) => setEditing({ ...editing, date: e.target.value })} /></label>
            <label>Location<input value={editing.location} onChange={(e) => setEditing({ ...editing, location: e.target.value })} /></label>
            <label>Distance<input placeholder="70.3, Olympic, 10k…" value={editing.distance} onChange={(e) => setEditing({ ...editing, distance: e.target.value })} /></label>
            <label>Priority
              <select value={editing.priority} onChange={(e) => setEditing({ ...editing, priority: e.target.value as Race['priority'] })}>
                <option value="A">A — main goal (shapes the plan)</option><option value="B">B — important</option><option value="C">C — training race</option>
              </select></label>
            <label>Website<input value={editing.url} onChange={(e) => setEditing({ ...editing, url: e.target.value })} /></label>
          </div>
          <label className="row" style={{ color: 'var(--text)' }}><input type="checkbox" checked={editing.date_confirmed} onChange={(e) => setEditing({ ...editing, date_confirmed: e.target.checked })} /> Date confirmed</label>
          <label>Notes<textarea rows={2} value={editing.notes} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} /></label>
          {error && <div className="error">{error}</div>}
          <div className="row"><button className="primary" onClick={submit}>Save</button><button onClick={() => setEditing(null)}>Cancel</button></div>
        </section>
      )}
      <section className="card">
        <h2>Upcoming</h2>
        {upcoming.length ? upcoming.map((r) => (
          <div key={r.id} className="spread">
            <div style={{ flex: 1 }}><Countdown race={r} today={b.today} />
              {r.notes && <div className="small muted" style={{ margin: '-4px 0 8px' }}>{r.notes}</div>}</div>
            {mode === 'local' && <div className="row">
              <button onClick={() => setEditing(r)}>Edit</button>
              <button className="danger" onClick={() => confirm(`Delete ${r.name}?`) && save(b.races.filter((x) => x.id !== r.id))}>Delete</button>
            </div>}
          </div>
        )) : <Empty>No upcoming races.</Empty>}
      </section>
      {past.length > 0 && (
        <section className="card">
          <h2>Past</h2>
          {past.map((r) => <div key={r.id} className="list-item"><div className="grow">{r.name}</div><span className="small muted">{niceDate(r.date)}</span></div>)}
        </section>
      )}
      {mode === 'pages' && <p className="small muted">Read-only copy. Edit races on your laptop with <code>python -m tri serve</code>.</p>}
    </div>
  )
}

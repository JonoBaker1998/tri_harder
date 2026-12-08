import { useState } from 'react'
import { api } from '../api'
import { useData } from '../data'
import { SPORT_LABEL, todayIso } from '../format'
import { toPayload, type ManualForm } from '../manual'

/** Form for an activity recorded without the watch. Local mode only. */
export default function AddActivity({ onDone }: { onDone: () => void }) {
  const { refresh } = useData()
  const [f, setF] = useState<ManualForm>({ sport: 'swim', date: todayIso(), time: '', duration: '', swim: '', distance: '', hr: '', name: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k: keyof ManualForm) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const swim = f.sport === 'swim'

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      await api.addActivity(toPayload(f))
      await refresh()
      onDone()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card stack" onSubmit={save}>
      <h2>Add an activity</h2>
      <p className="small muted" style={{ margin: 0 }}>For sessions recorded without your watch. It counts towards your plan like any Garmin activity.</p>
      <div className="form-grid">
        <label>Sport
          <select value={f.sport} onChange={set('sport')}>
            {Object.entries(SPORT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label>Date<input type="date" required value={f.date} onChange={set('date')} /></label>
        <label>Start time (optional)<input type="time" value={f.time} onChange={set('time')} /></label>
        <label>{swim ? 'Total pool time (min)' : 'Duration (min)'}<input inputMode="decimal" required value={f.duration} onChange={set('duration')} /></label>
        {swim && <label>Swim time (min, optional)<input inputMode="decimal" value={f.swim} onChange={set('swim')} placeholder="excl. rests" /></label>}
        <label>Distance (km, optional)<input inputMode="decimal" value={f.distance} onChange={set('distance')} /></label>
        <label>Avg heart rate (optional)<input inputMode="numeric" value={f.hr} onChange={set('hr')} /></label>
        <label>Name (optional)<input value={f.name} onChange={set('name')} placeholder="e.g. Forgot my watch" /></label>
      </div>
      {error && <div className="small" style={{ color: 'var(--red)' }}>{error}</div>}
      <div className="row">
        <button type="submit" className="primary" disabled={busy}>Save activity</button>
        <button type="button" onClick={onDone}>Cancel</button>
      </div>
    </form>
  )
}

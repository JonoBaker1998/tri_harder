import { useState } from 'react'
import { api } from '../api'
import { useData } from '../data'
import type { Session } from '../types'

const SENDABLE = new Set(['run', 'bike', 'swim'])

/** "Send to Garmin" for an upcoming run, ride or swim: becomes a structured workout on that day in Garmin Connect. */
export default function SendToGarmin({ s }: { s: Session }) {
  const { bundle: b, mode, refresh } = useData()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  if (mode !== 'local' || !SENDABLE.has(s.sport) || s.type === 'rest' || s.duration_min <= 0 || s.date < b.today) return null
  const sent = b.garmin_pushed?.[s.id]

  async function go(e: React.MouseEvent) {
    e.stopPropagation()
    setBusy(true); setErr('')
    try { await api.sendWorkout(s.id); await refresh() } catch (x) { setErr((x as Error).message) }
    setBusy(false)
  }
  return (
    <span className="send-garmin">
      {sent && <a className="small" href={sent.url} target="_blank" rel="noreferrer">⌚ In Garmin ✓</a>}
      <button className="small" disabled={busy} onClick={go} title="Adds this session as a workout on that day in your Garmin Connect calendar">
        {busy ? 'Sending…' : sent ? 'Resend' : '⌚ Send to Garmin'}</button>
      {err && <span className="small error">{err}</span>}
    </span>
  )
}

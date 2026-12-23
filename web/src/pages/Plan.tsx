import SendToGarmin from '../components/SendToGarmin'
import { useState } from 'react'
import { useData } from '../data'
import { api } from '../api'
import { Empty, SportDot } from '../components/bits'
import { minutes, niceDate } from '../format'
import { describeProposal, groupByWeek } from '../plan'
import type { Proposal, Session, SessionStatus } from '../types'
import { isoWeek, weekBounds } from '../weeks'

function SessionLine({ s, status, send }: { s: Session; status?: SessionStatus; send?: boolean }) {
  return (
    <div className="session">
      <SportDot sport={s.sport} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div><strong>{s.title}</strong> <span className="small muted">{niceDate(s.date).split(',').slice(0, 2).join(',')} · {minutes(s.duration_min)}{s.distance_km ? ` · ${s.distance_km} km` : ''} · {s.type}</span></div>
        {s.description && <div className="small muted">{s.description}</div>}
        {send && <div style={{ marginTop: 4 }}><SendToGarmin s={s} /></div>}
      </div>
      {status && <span className={`pill status-${status}`}>{status}</span>}
    </div>
  )
}

function ProposalCard({ p, week, onDecide, readOnly }: { p: Proposal; week: string; onDecide: (accept: boolean) => void; readOnly: boolean }) {
  const { bundle } = useData()
  const v = describeProposal(p, bundle.plan)
  const after = Array.isArray(v.after) ? v.after : v.after ? [v.after] : []
  return (
    <div className="card stack" style={{ borderColor: 'var(--accent)' }}>
      <div className="spread"><h3 style={{ margin: 0 }}>{v.title}</h3><span className="small muted">{week}</span></div>
      <div className="small">{p.reason}</div>
      {v.missing && <div className="error small">The session this refers to is no longer in your plan. Reject this one.</div>}
      <div className="grid">
        {(v.before || v.replaced?.length) && (
          <div><div className="small muted">Before</div>
            {v.before && <SessionLine s={v.before} />}
            {v.replaced && v.replaced.length > 8 ? <div className="small muted">{v.replaced.length} sessions</div> : v.replaced?.map((s) => <SessionLine key={s.id} s={s} />)}
          </div>
        )}
        {after.length > 0 && (
          <div><div className="small muted">After</div>
            {after.slice(0, 12).map((s) => <SessionLine key={s.id} s={s} />)}
            {after.length > 12 && <div className="small muted">…and {after.length - 12} more</div>}
          </div>
        )}
      </div>
      {!readOnly && (
        <div className="row">
          <button className="primary" disabled={v.missing} onClick={() => onDecide(true)}>Accept</button>
          <button onClick={() => onDecide(false)}>Reject</button>
        </div>
      )}
    </div>
  )
}

export default function PlanPage() {
  const { bundle: b, mode, refresh } = useData()
  const [error, setError] = useState('')
  const [showPast, setShowPast] = useState(false)
  const thisWeek = isoWeek(b.today)
  const pending = Object.entries(b.proposals).flatMap(([week, ps]) => ps.filter((p) => p.status === 'pending').map((p) => ({ week, p })))
  const weeks = [...groupByWeek(b.plan.sessions).entries()].filter(([w]) => showPast || w >= thisWeek)
  const goal = b.races.find((r) => r.id === b.plan.goal_race_id)
  const compliance = new Map(b.metrics.weeks.map((w) => [w.week, w.compliance]))

  async function decide(week: string, id: string, accept: boolean) {
    setError('')
    try { await api.decide(week, id, accept); await refresh() } catch (e) { setError((e as Error).message) }
  }
  async function acceptAll() {
    for (const { week, p } of pending) {
      try { await api.decide(week, p.id, true) } catch (e) { setError(`${p.id}: ${(e as Error).message}`); break }
    }
    await refresh()
  }
  const phaseFor = (week: string) => {
    const [mon, sun] = weekBounds(week)
    return b.plan.phases.find((ph) => ph.start <= sun && ph.end >= mon)
  }

  return (
    <div className="stack">
      <div className="spread">
        <h1>Plan</h1>
        <span className="muted small">{goal ? `Building to ${goal.name}` : 'General fitness'}</span>
      </div>
      {error && <div className="card error">{error}</div>}
      {pending.length > 0 && (
        <section className="stack">
          <div className="spread"><h2 style={{ margin: 0 }}>Waiting for your decision ({pending.length})</h2>
            {mode === 'local' && pending.length > 1 && <button onClick={acceptAll}>Accept all</button>}</div>
          {pending.map(({ week, p }) => <ProposalCard key={week + p.id} p={p} week={week} readOnly={mode !== 'local'} onDecide={(a) => decide(week, p.id, a)} />)}
        </section>
      )}
      {b.plan.phases.length > 0 && (
        <section className="card">
          <h2>Phases</h2>
          <div className="phases">
            {b.plan.phases.map((ph) => (
              <div key={ph.name + ph.start} className={`phase ${ph.start <= b.today && b.today <= ph.end ? 'current' : ''}`}>
                <strong>{ph.name}</strong><div className="small muted">{niceDate(ph.start)} – {niceDate(ph.end)}</div>
                {ph.focus && <div className="small">{ph.focus}</div>}
              </div>
            ))}
          </div>
        </section>
      )}
      <div className="row"><label className="row" style={{ color: 'var(--text)' }}><input type="checkbox" checked={showPast} onChange={(e) => setShowPast(e.target.checked)} /> Show past weeks</label></div>
      {weeks.length ? weeks.map(([week, sessions]) => {
        const [mon, sun] = weekBounds(week)
        const total = sessions.filter((s) => s.type !== 'rest').reduce((t, s) => t + s.duration_min, 0)
        const c = compliance.get(week)
        const phase = phaseFor(week)
        return (
          <section key={week} className="card" style={week === thisWeek ? { borderColor: 'var(--accent)' } : undefined}>
            <div className="spread">
              <h2 style={{ margin: 0 }}>{week === thisWeek ? 'This week' : week} <span className="small muted">{niceDate(mon)} – {niceDate(sun)}</span></h2>
              <span className="small muted">{phase ? `${phase.name} · ` : ''}{minutes(total)} planned{c != null && week <= thisWeek ? ` · ${Math.round(c * 100)}% done` : ''}</span>
            </div>
            {sessions.map((s) => <SessionLine key={s.id} s={s} status={b.metrics.sessions[s.id]?.status} send />)}
          </section>
        )
      }) : <Empty>No plan yet. In Claude Code, run <code>/draft-plan</code>, then accept the draft here.</Empty>}
    </div>
  )
}

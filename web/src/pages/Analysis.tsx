import { useState } from 'react'
import { useData } from '../data'
import { Empty, OnTrack } from '../components/bits'
import Markdown from '../components/Markdown'
import { ComplianceChart, FitnessChart, FormChart, WeeklyVolume } from '../charts/Charts'
import { minutes, SPORT_LABEL } from '../format'
import { isoWeek } from '../weeks'

export default function Analysis() {
  const { bundle: b } = useData()
  const [table, setTable] = useState(false)
  const current = isoWeek(b.today)
  const past = b.metrics.weeks.filter((w) => w.week <= current)
  const firstActive = b.metrics.fitness.findIndex((f) => f.ctl > 0)
  const fitness = b.metrics.fitness.slice(Math.max(firstActive - 3, b.metrics.fitness.length - 120, 0))
  const hasActivity = b.activities.length > 0
  const reviews = Object.entries(b.reviews).sort(([a], [z]) => z.localeCompare(a))

  return (
    <div className="stack">
      <h1>Analysis</h1>
      <section className="card"><h2>Am I on track?</h2><OnTrack value={b.metrics.on_track} /></section>
      <section className="card">
        <div className="spread"><h2>Weekly training volume</h2>
          <button className="small" onClick={() => setTable(!table)}>{table ? 'Chart' : 'Table'}</button></div>
        {!hasActivity ? <Empty>No activities yet.</Empty> : table ? (
          <div className="table-wrap"><table>
            <thead><tr><th>Week</th>{Object.keys(SPORT_LABEL).map((s) => <th key={s}>{SPORT_LABEL[s]}</th>)}<th>Plan done</th></tr></thead>
            <tbody>{[...past].reverse().map((w) => (
              <tr key={w.week}><td>{w.week}</td>
                {Object.keys(SPORT_LABEL).map((s) => <td key={s}>{w.by_sport[s] ? `${minutes(w.by_sport[s].actual_min)} / ${minutes(w.by_sport[s].planned_min)}` : '—'}</td>)}
                <td>{w.compliance != null ? `${Math.round(w.compliance * 100)}%` : '—'}</td></tr>))}</tbody>
          </table></div>
        ) : <WeeklyVolume weeks={past} />}
      </section>
      <div className="grid">
        <section className="card">
          <h2>Fitness and fatigue</h2>
          {hasActivity ? <FitnessChart points={fitness} /> : <Empty>Builds up as activities come in.</Empty>}
        </section>
        <section className="card">
          <h2>Form <span className="small muted">(fitness − fatigue)</span></h2>
          {hasActivity ? <FormChart points={fitness} /> : <Empty>—</Empty>}
          <p className="small muted" style={{ margin: '8px 0 0' }}>Below 0 means you're carrying fatigue. That's normal in a build. Below −30 for a while is a warning sign.</p>
        </section>
      </div>
      <section className="card">
        <h2>Plan completion by week</h2>
        {past.some((w) => w.compliance != null) ? <ComplianceChart weeks={past.filter((w) => w.week < current)} /> : <Empty>Appears once you have a plan.</Empty>}
      </section>
      <section className="card stack">
        <h2>Coach reviews</h2>
        {reviews.length ? reviews.map(([week, text]) => (
          <details key={week} open={week === reviews[0][0]}><summary><strong>{week}</strong></summary><Markdown text={text} /></details>
        )) : <Empty>No reviews yet. Run <code>/weekly-review</code> in Claude Code.</Empty>}
      </section>
    </div>
  )
}

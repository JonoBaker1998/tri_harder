import SendToGarmin from '../components/SendToGarmin'
import { Link } from 'react-router-dom'
import { useData } from '../data'
import { Countdown, Empty, OnTrack, SportDot } from '../components/bits'
import Markdown from '../components/Markdown'
import { distance, minutes, niceDate, SPORT_LABEL } from '../format'
import { isoWeek } from '../weeks'
import { timeLabel, titleIn } from '../describe'

export function upcomingRaces(races: { date: string; priority: string }[], today: string) {
  return races
    .filter((r) => r.date >= today)
    .sort((a, b) => (a.priority === 'A' ? 0 : 1) - (b.priority === 'A' ? 0 : 1) || a.date.localeCompare(b.date))
}

export default function Today() {
  const { bundle: b } = useData()
  const today = b.today
  const races = upcomingRaces(b.races, today) as typeof b.races
  const week = b.metrics.weeks.find((w) => w.week === isoWeek(today))
  const todays = b.plan.sessions.filter((s) => s.date === today)
  const pending = Object.values(b.proposals).flat().filter((p) => p.status === 'pending').length
  const reviewKeys = Object.keys(b.reviews).sort()
  const latestReview = reviewKeys.length ? b.reviews[reviewKeys[reviewKeys.length - 1]] : null
  const recent = [...b.activities].sort((x, y) => y.start.localeCompare(x.start)).slice(0, 5)

  return (
    <div className="stack">
      <h1>{niceDate(today)}</h1>
      {pending > 0 && (
        <div className="card row" style={{ borderColor: 'var(--accent)' }}>
          <strong>{pending} plan change{pending > 1 ? 's' : ''} waiting for you.</strong>
          <Link to="/plan">Review in Plan →</Link>
        </div>
      )}
      <div className="grid">
        <section className="card">
          <h2>Race countdown</h2>
          {races.length ? races.slice(0, 4).map((r) => <Countdown key={r.id} race={r} today={today} />)
            : <Empty>No upcoming races. <Link to="/races">Add one</Link>.</Empty>}
        </section>
        <section className="card">
          <h2>Am I on track?</h2>
          <OnTrack value={b.metrics.on_track} />
        </section>
      </div>
      <div className="grid">
        <section className="card">
          <h2>Today</h2>
          {todays.length ? todays.map((s) => (
            <div key={s.id} className="row" style={{ padding: '6px 0' }}>
              <SportDot sport={s.sport} />
              <div style={{ flex: 1 }}>
                <strong>{s.title}</strong> <span className="muted small">{minutes(s.duration_min)} · {s.type}</span>
                {s.description && <div className="small muted">{s.description}</div>}
                <div style={{ marginTop: 4 }}><SendToGarmin s={s} /></div>
              </div>
              <span className="pill">{b.metrics.sessions[s.id]?.status ?? 'upcoming'}</span>
            </div>
          )) : <Empty>Nothing planned today{b.plan.sessions.length ? ' — rest or play.' : '. Run /draft-plan in Claude Code to get started.'}</Empty>}
        </section>
        <section className="card">
          <h2>This week</h2>
          {week && Object.keys(week.by_sport).length ? (
            <div className="stack">
              {Object.entries(week.by_sport).map(([sport, v]) => {
                const pct = v.planned_min ? Math.min(100, (v.actual_min / v.planned_min) * 100) : 100
                return (
                  <div key={sport} className={`sport-${sport}`}>
                    <div className="spread small"><span><SportDot sport={sport} /> {SPORT_LABEL[sport]}</span>
                      <span className="muted">{minutes(v.actual_min)} / {minutes(v.planned_min)} planned</span></div>
                    <div className="bar"><span style={{ width: `${pct}%` }} /></div>
                  </div>
                )
              })}
            </div>
          ) : <Empty>No training planned or logged this week yet.</Empty>}
        </section>
      </div>
      <div className="grid">
        <section className="card">
          <div className="spread"><h2>Latest coach review</h2>{latestReview && <Link to="/analysis" className="small">All reviews</Link>}</div>
          {latestReview ? <Markdown text={latestReview.split('\n').slice(0, 14).join('\n')} />
            : <Empty>No reviews yet. Run /weekly-review in Claude Code on Sunday.</Empty>}
        </section>
        <section className="card">
          <div className="spread"><h2>Recent activities</h2><Link to="/activities" className="small">All</Link></div>
          {recent.length ? recent.map((a) => (
            <Link key={a.id} to={`/activities/${a.id}`} className="list-item">
              <SportDot sport={a.sport} />
              <div className="grow"><div className="title">{titleIn(b, a)}</div><div className="small muted">{niceDate(a.start)}</div></div>
              <div className="small">{distance(a.distance_m)} · {timeLabel(a)}</div>
            </Link>
          )) : <Empty>No activities yet. Sync Garmin in Settings or run <code>python -m tri sync</code>.</Empty>}
        </section>
      </div>
    </div>
  )
}

import SendToGarmin from '../components/SendToGarmin'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../data'
import { Empty } from '../components/bits'
import { distance, minutes, niceDate } from '../format'
import { timeLabel, titleIn } from '../describe'
import { isoWeek } from '../weeks'
import { upcomingRaces } from './Today'
import {
  badges, currentStreak, dayOf, dayStatus, emojiFor, funFacts, monthGrid, monthStats, shiftMonth, type DayStatus,
} from '../calendar'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const STATUS_LABEL: Record<DayStatus, string> = {
  done: 'Nailed it', partial: 'Some done', missed: 'Missed', bonus: 'Off-plan training',
  rest: 'Rest day', upcoming: 'Coming up', empty: '',
}
const CHEERS = ['Nailed it! 🎉', 'Boom! 💥', 'Legend! 🏆', 'Look at you go! 🚀', 'Coach is proud! 🥳']

function monthName(ym: string) {
  return new Date(`${ym}-01T00:00:00Z`).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

export default function CalendarPage() {
  const { bundle: b } = useData()
  const today = b.today
  const [ym, setYm] = useState(today.slice(0, 7))
  const [picked, setPicked] = useState(today)

  const byDay = useMemo(() => {
    const m = new Map<string, typeof b.activities>()
    for (const a of b.activities) {
      if (a.source === 'strava') continue
      const d = dayOf(a)
      if (!m.has(d)) m.set(d, [])
      m.get(d)!.push(a)
    }
    return m
  }, [b.activities])
  const acts = useMemo(() => [...byDay.values()].flat(), [byDay])
  const sessionsOn = (d: string) => b.plan.sessions.filter((s) => s.date === d)
  const statusOn = (d: string): DayStatus => {
    if (d > today) return sessionsOn(d).length ? (sessionsOn(d).every((s) => s.type === 'rest') ? 'rest' : 'upcoming') : 'empty'
    return dayStatus(sessionsOn(d), b.metrics.sessions, byDay.get(d)?.length ?? 0)
  }

  const grid = monthGrid(ym)
  const stats = monthStats(acts, ym)
  const streak = currentStreak(acts, today)
  const allBadges = badges(acts)
  const earned = allBadges.filter((x) => x.earned).length
  const facts = funFacts(acts)
  const race = upcomingRaces(b.races, today)[0] as (typeof b.races)[number] | undefined
  const planStart = b.plan.phases[0]?.start
  const raceProgress = race && planStart && race.date > planStart
    ? Math.min(100, Math.max(0, ((+new Date(today) - +new Date(planStart)) / (+new Date(race.date) - +new Date(planStart))) * 100)) : null
  const daysToRace = race ? Math.round((+new Date(race.date) - +new Date(today)) / 86_400_000) : null
  const monthSessions = b.plan.sessions.filter((s) => s.date.startsWith(ym) && s.type !== 'rest' && s.date <= today)
  const monthDone = monthSessions.filter((s) => ['done', 'partial'].includes(b.metrics.sessions[s.id]?.status ?? '')).length

  const pickedSessions = sessionsOn(picked)
  const pickedActs = byDay.get(picked) ?? []
  const pickedStatus = statusOn(picked)
  const cheer = CHEERS[(+picked.slice(8, 10)) % CHEERS.length]

  return (
    <div className="stack cal-page">
      <div className="cal-hero">
        <div>
          <h1>🗓️ Your training calendar</h1>
          <p className="muted" style={{ margin: 0 }}>Click any day to see what was planned and what you actually did.</p>
        </div>
        <div className="hero-chips">
          <div className="hero-chip"><span className="big">{streak ? '🔥' : '🧊'} {streak}</span><span className="small muted">day streak</span></div>
          <div className="hero-chip"><span className="big">🏅 {earned}/{allBadges.length}</span><span className="small muted">badges</span></div>
          {race && daysToRace !== null && (
            <div className="hero-chip race-chip">
              <span className="big">🇬🇷 {daysToRace}</span><span className="small muted">days to {race.name.replace('IRONMAN ', '')}</span>
              {raceProgress !== null && <div className="journey" title={`${raceProgress.toFixed(0)}% of the way from plan start to race day`}>
                <span style={{ width: `${raceProgress}%` }} /><i style={{ left: `${raceProgress}%` }}>🚴</i>
              </div>}
            </div>
          )}
        </div>
      </div>

      <section className="card">
        <div className="spread cal-head">
          <button onClick={() => setYm(shiftMonth(ym, -1))} aria-label="Previous month">‹</button>
          <h2 style={{ margin: 0 }}>{monthName(ym)}</h2>
          <div className="row">
            {ym !== today.slice(0, 7) && <button onClick={() => { setYm(today.slice(0, 7)); setPicked(today) }}>Today</button>}
            <button onClick={() => setYm(shiftMonth(ym, 1))} aria-label="Next month">›</button>
          </div>
        </div>
        <div className="cal-grid" role="grid">
          {WEEKDAYS.map((d) => <div key={d} className="cal-wd">{d}</div>)}
          <div className="cal-wd">Week</div>
          {grid.map((week) => {
            const w = b.metrics.weeks.find((x) => x.week === isoWeek(week[0]))
            const planned = w ? Object.values(w.by_sport).reduce((t, v) => t + v.planned_min, 0) : 0
            const actual = w ? Object.values(w.by_sport).reduce((t, v) => t + v.actual_min, 0) : 0
            return [
              ...week.map((d) => {
                const st = statusOn(d)
                const ss = sessionsOn(d)
                const as = byDay.get(d) ?? []
                return (
                  <button key={d} role="gridcell"
                    className={`cal-day st-${st}${d.startsWith(ym) ? '' : ' out'}${d === today ? ' today' : ''}${d === picked ? ' picked' : ''}`}
                    onClick={() => { setPicked(d); if (!d.startsWith(ym)) setYm(d.slice(0, 7)) }}
                    aria-label={`${niceDate(d)}${STATUS_LABEL[st] ? `: ${STATUS_LABEL[st]}` : ''}`}>
                    <span className="num">{+d.slice(8, 10)}</span>
                    <span className="emo">
                      {as.map((a) => <span key={a.id}>{emojiFor(a)}</span>)}
                      {ss.filter((s) => s.type !== 'rest' && !['done', 'partial'].includes(b.metrics.sessions[s.id]?.status ?? ''))
                        .map((s) => <span key={s.id} className="ghost">{emojiFor(s)}</span>)}
                      {!as.length && ss.length > 0 && ss.every((s) => s.type === 'rest') && <span className="ghost">😴</span>}
                    </span>
                    {st === 'done' && <span className="tick" aria-hidden>✓</span>}
                  </button>
                )
              }),
              <div key={`w-${week[0]}`} className="cal-week" title={planned ? `${minutes(actual)} of ${minutes(planned)} planned` : actual ? minutes(actual) : ''}>
                {planned || actual ? <>
                  <span className="small">{minutes(actual)}</span>
                  {planned > 0 && <div className="bar"><span style={{ width: `${Math.min(100, (actual / planned) * 100)}%` }} /></div>}
                </> : <span className="muted small">–</span>}
              </div>,
            ]
          })}
        </div>
        <div className="legend cal-legend">
          {(['done', 'partial', 'bonus', 'missed', 'rest'] as DayStatus[]).map((s) => (
            <span key={s}><i className={`swatch st-${s}`} />{STATUS_LABEL[s]}</span>
          ))}
          <span><span className="ghost">🏃</span> planned</span>
        </div>
      </section>

      <section className={`card day-panel st-${pickedStatus}`} key={picked}>
        <div className="spread">
          <h2 style={{ margin: 0 }}>{niceDate(picked)}{picked === today ? ' · today' : ''}</h2>
          {STATUS_LABEL[pickedStatus] && <span className={`pill st-pill st-${pickedStatus}`}>{pickedStatus === 'done' ? cheer : STATUS_LABEL[pickedStatus]}</span>}
        </div>
        {!pickedSessions.length && !pickedActs.length && <Empty>Nothing planned, nothing logged. A free day! 🌴</Empty>}
        {pickedSessions.length > 0 && <h3 className="day-sub">Planned</h3>}
        {pickedSessions.map((s) => {
          const st = b.metrics.sessions[s.id]?.status ?? (s.date > today ? 'upcoming' : 'missed')
          return (
            <div key={s.id} className="session">
              <span className="emo-lg">{emojiFor(s)}</span>
              <div style={{ flex: 1 }}>
                <strong>{s.title}</strong> {s.duration_min > 0 && <span className="muted small">{minutes(s.duration_min)}</span>}
                {s.description && <div className="small muted">{s.description}</div>}
                <div style={{ marginTop: 4 }}><SendToGarmin s={s} /></div>
              </div>
              {s.type !== 'rest' && <span className={`pill status-${st}`}>{st}</span>}
            </div>
          )
        })}
        {pickedActs.length > 0 && <h3 className="day-sub">What you did</h3>}
        {pickedActs.map((a) => (
          <Link key={a.id} to={`/activities/${a.id}`} className="list-item">
            <span className="emo-lg">{emojiFor(a)}</span>
            <div className="grow"><div className="title">{titleIn(b, a)}</div>
              <div className="small muted">{a.start.slice(11, 16)}{a.elevation_gain_m ? ` · ↗ ${Math.round(a.elevation_gain_m)} m` : ''}{a.avg_hr ? ` · ♥ ${a.avg_hr}` : ''}</div></div>
            <div className="small">{distance(a.distance_m)} · {timeLabel(a)}</div>
          </Link>
        ))}
      </section>

      <section className="card">
        <h2>📊 {monthName(ym)} in numbers</h2>
        <div className="stats fun-stats">
          <div className="stat"><div className="v">{minutes(stats.minutes)}</div><div className="k">⏱️ training time</div></div>
          <div className="stat"><div className="v">{stats.activeDays}</div><div className="k">📅 active days</div></div>
          <div className="stat"><div className="v">{monthSessions.length ? `${monthDone}/${monthSessions.length}` : '–'}</div><div className="k">✅ planned sessions done</div></div>
          <div className="stat"><div className="v">{distance(stats.distance.swim)}</div><div className="k">🏊 swum</div></div>
          <div className="stat"><div className="v">{distance(stats.distance.bike)}</div><div className="k">🚴 ridden</div></div>
          <div className="stat"><div className="v">{distance(stats.distance.run)}</div><div className="k">🏃 run</div></div>
          <div className="stat"><div className="v">{stats.climbM} m</div><div className="k">⛰️ climbed</div></div>
          <div className="stat"><div className="v">{stats.longestStreak} {stats.longestStreak === 1 ? 'day' : 'days'}</div><div className="k">🔥 longest streak</div></div>
        </div>
      </section>

      <div className="grid">
        <section className="card">
          <h2>🏅 Badges</h2>
          <div className="badges">
            {allBadges.map((x) => (
              <div key={x.id} className={`badge${x.earned ? ' earned' : ''}`} title={x.desc}>
                <span className="b-emo">{x.earned ? x.emoji : '🔒'}</span>
                <span className="b-title">{x.title}</span>
                <span className="small muted">{x.desc}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="card">
          <h2>🤓 Fun facts (all time)</h2>
          {facts.length ? <ul className="facts">{facts.map((f) => <li key={f}>{f}</li>)}</ul>
            : <Empty>Log some training and the facts will roll in.</Empty>}
        </section>
      </div>
    </div>
  )
}

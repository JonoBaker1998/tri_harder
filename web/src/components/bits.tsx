import type { OnTrack as OnTrackT, Race } from '../types'
import { daysUntil, niceDate, SPORT_LABEL } from '../format'

export function SportDot({ sport }: { sport: string }) {
  return <span className={`dot sport-${sport}`} title={SPORT_LABEL[sport] ?? sport} />
}

export function OnTrack({ value }: { value: OnTrackT }) {
  const label = { green: 'On track', amber: 'Slightly off', red: 'Off track', unknown: 'Not enough plan yet' }[value.status]
  return (
    <div>
      <div className={`light light-${value.status}`}><i />{label}</div>
      <ul className="small muted" style={{ margin: '8px 0 0', paddingLeft: 18 }}>
        {value.reasons.map((r) => <li key={r}>{r === 'overreaching' ? `Fatigue is high (form ${value.tsb}) — consider easing off` : r}</li>)}
      </ul>
    </div>
  )
}

export function Countdown({ race, today }: { race: Race; today: string }) {
  const d = daysUntil(race.date, today)
  return (
    <div className={`countdown prio-${race.priority}`}>
      <div className="days">{d}</div>
      <div>
        <div><strong>{race.name}</strong> <span className="pill">{race.priority} race</span>{' '}
          {!race.date_confirmed && <span className="pill badge-warn">date unconfirmed</span>}</div>
        <div className="small muted">{d === 1 ? 'day' : 'days'} · {niceDate(race.date)}{race.location ? ` · ${race.location}` : ''}</div>
      </div>
    </div>
  )
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="empty">{children}</div>
}

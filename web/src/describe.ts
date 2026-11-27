import type { Activity, Bundle } from './types'
import { duration } from './format'

type HrSettings = { max_hr?: number | null; rest_hr?: number | null }

const LONG_MIN: Record<string, number> = { run: 75, bike: 150 }

/** Effort from average HR as a share of heart-rate reserve (same zones as the coach notes). */
export function effortWord(avgHr: number | null, s: HrSettings): string | null {
  const { max_hr: mx, rest_hr: rest } = s
  if (!avgHr || !mx || !rest || mx <= rest) return null
  const r = (avgHr - rest) / (mx - rest)
  if (r < 0.6) return 'Recovery'
  if (r < 0.7) return 'Aerobic'
  if (r < 0.8) return 'Tempo'
  if (r < 0.9) return 'Threshold'
  return 'Hard'
}

/** A title that says what the session was: the planned session's title if matched, else effort + sport. */
export function activityTitle(a: Activity, s: HrSettings, sessionTitle?: string): string {
  if (sessionTitle) return sessionTitle
  if (a.sport === 'swim') return a.polyline.length > 1 ? 'Open-water swim' : 'Pool swim'
  if (a.sport === 'strength') return 'Strength session'
  if (a.sport !== 'run' && a.sport !== 'bike') return a.name
  const noun = a.sport === 'run' ? 'run' : 'ride'
  const effort = effortWord(a.avg_hr, s)
  const long = a.duration_s / 60 >= LONG_MIN[a.sport]
  const words = [long ? 'Long' : null, effort ? (long ? effort.toLowerCase() : effort) : null, noun].filter(Boolean) as string[]
  const t = words.join(' ')
  return t[0].toUpperCase() + t.slice(1)
}

/** Title for an activity in the context of the loaded bundle (plan match + HR settings). */
export function titleIn(b: Bundle, a: Activity): string {
  const sid = Object.entries(b.metrics.sessions).find(([, v]) => v.activity_id === a.id)?.[0]
  const session = sid ? b.plan.sessions.find((s) => s.id === sid) : undefined
  return activityTitle(a, b.settings as HrSettings, session?.title)
}

/** "27:21 swim · 1:11:49 pool" for pool swims with rests; plain time otherwise. */
export function timeLabel(a: Activity): string {
  if (poolRests(a) && a.moving_s)
    return `${duration(a.moving_s)} swim · ${duration(a.duration_s)} pool`
  return duration(a.duration_s)
}

/** A pool swim where the watch recorded meaningful rest time (open water has no "pool time"). */
export function poolRests(a: Activity): boolean {
  return a.sport === 'swim' && a.polyline.length <= 1 && !!a.moving_s && a.moving_s < a.duration_s - 60
}

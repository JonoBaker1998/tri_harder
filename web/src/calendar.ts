// Calendar page logic: month grids, day status, monthly stats, streaks, badges and fun facts.
import { activeSeconds } from './format'
import type { Activity, Session, SessionStatus } from './types'
import { addDays, isoWeek } from './weeks'

/** Local calendar date of an activity (its start keeps the local offset). */
export const dayOf = (a: Pick<Activity, 'start'>) => a.start.slice(0, 10)
const hourOf = (a: Pick<Activity, 'start'>) => Number(a.start.slice(11, 13))

export function shiftMonth(ym: string, n: number): string {
  const d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1))
  return d.toISOString().slice(0, 7)
}

/** Weeks (Mon–Sun) covering the month, as YYYY-MM-DD strings. */
export function monthGrid(ym: string): string[][] {
  const first = `${ym}-01`
  const dow = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7
  let d = addDays(first, -dow)
  const last = addDays(`${shiftMonth(ym, 1)}-01`, -1)
  const weeks: string[][] = []
  while (d <= last) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)))
    d = addDays(d, 7)
  }
  return weeks
}

const SPORT_EMOJI: Record<string, string> = { swim: '🏊', bike: '🚴', run: '🏃', strength: '💪', other: '✨' }

export function emojiFor(x: { sport: string; name?: string; type?: string }): string {
  if (x.type === 'rest') return '😴'
  if (x.sport === 'other' && x.name) {
    if (/hike|wander/i.test(x.name)) return '🥾'
    if (/walk|gehen/i.test(x.name)) return '🚶'
    if (/kite/i.test(x.name)) return '🪁'
  }
  return SPORT_EMOJI[x.sport] ?? '✨'
}

export type DayStatus = 'done' | 'partial' | 'missed' | 'bonus' | 'rest' | 'upcoming' | 'empty'

export function dayStatus(
  sessions: Session[],
  statuses: Record<string, { status: SessionStatus }>,
  activityCount: number,
): DayStatus {
  const work = sessions.filter((s) => s.type !== 'rest')
  if (!work.length) return activityCount ? 'bonus' : sessions.length ? 'rest' : 'empty'
  const st = work.map((s) => statuses[s.id]?.status ?? 'upcoming')
  if (st.every((x) => x === 'done')) return 'done'
  if (st.some((x) => x === 'done' || x === 'partial')) return 'partial'
  if (st.every((x) => x === 'upcoming')) return 'upcoming'
  return activityCount ? 'bonus' : 'missed'
}

function longestRun(days: string[]): number {
  const sorted = [...new Set(days)].sort()
  let best = 0, run = 0, prev = ''
  for (const d of sorted) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}

export interface MonthStats {
  activities: number
  minutes: number
  activeDays: number
  distance: Record<'swim' | 'bike' | 'run', number>
  climbM: number
  longestStreak: number
}

export function monthStats(acts: Activity[], ym: string): MonthStats {
  const inMonth = acts.filter((a) => dayOf(a).startsWith(ym))
  const distance = { swim: 0, bike: 0, run: 0 }
  for (const a of inMonth) if (a.sport in distance) distance[a.sport as keyof typeof distance] += a.distance_m ?? 0
  return {
    activities: inMonth.length,
    minutes: Math.round(inMonth.reduce((t, a) => t + activeSeconds(a), 0) / 60),
    activeDays: new Set(inMonth.map(dayOf)).size,
    distance,
    climbM: Math.round(inMonth.reduce((t, a) => t + (a.elevation_gain_m ?? 0), 0)),
    longestStreak: longestRun(inMonth.map(dayOf)),
  }
}

/** Consecutive active days ending today (or yesterday, so today isn't "lost" before you train). */
export function currentStreak(acts: Activity[], today: string): number {
  const days = new Set(acts.map(dayOf))
  let d = days.has(today) ? today : addDays(today, -1)
  let n = 0
  while (days.has(d)) { n++; d = addDays(d, -1) }
  return n
}

export interface Badge { id: string; emoji: string; title: string; desc: string; earned: boolean }

export function badges(acts: Activity[]): Badge[] {
  const km = (a: Activity) => (a.distance_m ?? 0) / 1000
  const weeks = new Map<string, Set<string>>()
  for (const a of acts) {
    const w = isoWeek(dayOf(a))
    if (!weeks.has(w)) weeks.set(w, new Set())
    weeks.get(w)!.add(a.sport)
  }
  const list: [string, string, string, string, boolean][] = [
    ['early-bird', '🌅', 'Early bird', 'Started before 7am', acts.some((a) => hourOf(a) < 7)],
    ['night-owl', '🦉', 'Night owl', 'Started after 9pm', acts.some((a) => hourOf(a) >= 21)],
    ['open-water', '🌊', 'Open water', 'An open-water swim', acts.some((a) => a.sport === 'swim' && a.polyline.length > 1)],
    ['two-k-swim', '🐬', 'Dolphin', 'Swim 2 km in one go', acts.some((a) => a.sport === 'swim' && km(a) >= 2)],
    ['mountain-goat', '🐐', 'Mountain goat', '300 m+ of climbing in one go', acts.some((a) => (a.elevation_gain_m ?? 0) >= 300)],
    ['ten-k', '🔟', '10K club', 'Run 10 km', acts.some((a) => a.sport === 'run' && km(a) >= 10)],
    ['half', '🥈', 'Half way there', 'Run 21.1 km', acts.some((a) => a.sport === 'run' && km(a) >= 21.1)],
    ['century', '💯', 'Century', 'Ride 100 km', acts.some((a) => a.sport === 'bike' && km(a) >= 100)],
    ['tri-week', '🔱', 'Triathlete week', 'Swim, bike and run in one week', [...weeks.values()].some((s) => s.has('swim') && s.has('bike') && s.has('run'))],
    ['streak-5', '🔥', 'On fire', '5 active days in a row', longestRun(acts.map(dayOf)) >= 5],
  ]
  return list.map(([id, emoji, title, desc, earned]) => ({ id, emoji, title, desc, earned }))
}

const TABLE_MOUNTAIN_M = 1085
const TO_COSTA_NAVARINO_KM = 7700 // Cape Town → Messinia, as the crow flies (roughly)

export function funFacts(acts: Activity[]): string[] {
  const sum = (sport: string | null, f: (a: Activity) => number) =>
    acts.filter((a) => !sport || a.sport === sport).reduce((t, a) => t + f(a), 0)
  const swimM = sum('swim', (a) => a.distance_m ?? 0)
  const runKm = sum('run', (a) => a.distance_m ?? 0) / 1000
  const allKm = sum(null, (a) => a.distance_m ?? 0) / 1000
  const climb = sum(null, (a) => a.elevation_gain_m ?? 0)
  const facts: string[] = []
  if (swimM) facts.push(`🏊 ${Math.round(swimM / 50)} lengths of a 50 m pool`)
  if (climb) facts.push(`⛰️ ${(climb / TABLE_MOUNTAIN_M).toFixed(1)}× Table Mountain climbed`)
  if (runKm) facts.push(`🏃 ${(runKm / 21.1).toFixed(1)} half marathons run (race day needs 1!)`)
  if (allKm) facts.push(`🇬🇷 ${((allKm / TO_COSTA_NAVARINO_KM) * 100).toFixed(1)}% of the way from Cape Town to Costa Navarino`)
  return facts
}

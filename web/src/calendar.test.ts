import { describe, expect, it } from 'vitest'
import { badges, currentStreak, dayStatus, emojiFor, funFacts, monthGrid, monthStats, shiftMonth } from './calendar'
import type { Activity, Session, SessionStatus } from './types'

const act = (id: string, start: string, extra: Partial<Activity> = {}): Activity => ({
  id, source: 'garmin', sport: 'run', name: id, start, duration_s: 1800, moving_s: null, distance_m: 5000,
  elevation_gain_m: null, avg_hr: null, max_hr: null, avg_speed_mps: null, avg_power_w: null, laps: [], polyline: [], ...extra,
})
const ses = (id: string, date: string, extra: Partial<Session> = {}): Session => ({
  id, date, sport: 'run', type: 'easy', title: id, duration_min: 30, distance_km: null, intensity: 2, description: '', ...extra,
})

describe('monthGrid', () => {
  it('starts on the Monday before the 1st and covers whole weeks', () => {
    const g = monthGrid('2026-12')
    expect(g[0][0]).toBe('2026-11-30')
    expect(g[g.length - 1][6]).toBe('2027-01-03')
    expect(g.every((w) => w.length === 7)).toBe(true)
  })
})

describe('shiftMonth', () => {
  it('crosses year boundaries', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
  })
})

describe('emojiFor', () => {
  it('uses sport emojis and spots hikes in German Garmin names', () => {
    expect(emojiFor({ sport: 'swim' })).toBe('🏊')
    expect(emojiFor({ sport: 'other', name: 'Cape Town Wandern' })).toBe('🥾')
    expect(emojiFor({ sport: 'other', type: 'rest' })).toBe('😴')
  })
})

describe('dayStatus', () => {
  const st = (s: SessionStatus) => ({ status: s, activity_id: null })
  it('is done when every non-rest session is done', () => {
    expect(dayStatus([ses('a', 'd'), ses('r', 'd', { type: 'rest' })], { a: st('done'), r: st('done') }, 0)).toBe('done')
  })
  it('is missed when nothing was done and no activity happened', () => {
    expect(dayStatus([ses('a', 'd')], { a: st('missed') }, 0)).toBe('missed')
  })
  it('is bonus when you trained off-plan instead', () => {
    expect(dayStatus([ses('a', 'd')], { a: st('missed') }, 1)).toBe('bonus')
    expect(dayStatus([], {}, 2)).toBe('bonus')
  })
  it('is partial with some done, rest with only rest, empty with nothing', () => {
    expect(dayStatus([ses('a', 'd'), ses('b', 'd')], { a: st('done'), b: st('missed') }, 0)).toBe('partial')
    expect(dayStatus([ses('r', 'd', { type: 'rest' })], { r: st('done') }, 0)).toBe('rest')
    expect(dayStatus([], {}, 0)).toBe('empty')
  })
})

describe('monthStats', () => {
  it('totals time, distance, climbing and active days within the month', () => {
    const acts = [
      act('a', '2026-12-07T06:00:00+02:00', { sport: 'swim', duration_s: 3000, moving_s: 1500, distance_m: 1600 }),
      act('b', '2026-12-08T21:00:00+02:00', { elevation_gain_m: 30 }),
      act('c', '2026-12-08T22:00:00+02:00', { distance_m: 2000 }),
      act('x', '2026-11-30T08:00:00+02:00'),
    ]
    const m = monthStats(acts, '2026-12')
    expect(m.activities).toBe(3)
    expect(m.minutes).toBe(25 + 30 + 30)
    expect(m.activeDays).toBe(2)
    expect(m.distance.swim).toBe(1600)
    expect(m.distance.run).toBe(7000)
    expect(m.climbM).toBe(30)
    expect(m.longestStreak).toBe(2)
  })
})

describe('currentStreak', () => {
  it('counts consecutive active days ending today or yesterday', () => {
    const acts = [act('a', '2026-12-20T08:00:00+02:00'), act('b', '2026-12-21T08:00:00+02:00'), act('c', '2026-12-22T08:00:00+02:00')]
    expect(currentStreak(acts, '2026-12-23')).toBe(3)
    expect(currentStreak(acts, '2026-12-22')).toBe(3)
    expect(currentStreak(acts, '2026-12-25')).toBe(0)
  })
})

describe('badges', () => {
  it('awards early bird, mountain goat and the first open-water swim', () => {
    const acts = [
      act('a', '2026-12-07T06:26:00+02:00', { sport: 'swim', distance_m: 1600 }),
      act('b', '2026-12-19T08:54:00+02:00', { sport: 'other', name: 'Wandern', elevation_gain_m: 386 }),
      act('c', '2026-12-17T09:00:00+02:00', { sport: 'swim', polyline: [[-33.1, 18.0], [-33.2, 18.1]] }),
    ]
    const earned = badges(acts).filter((x) => x.earned).map((x) => x.id)
    expect(earned).toEqual(expect.arrayContaining(['early-bird', 'mountain-goat', 'open-water']))
    expect(earned).not.toContain('century')
  })
})

describe('funFacts', () => {
  it('turns totals into something to smile about', () => {
    const facts = funFacts([act('a', '2026-12-07T06:00:00+02:00', { sport: 'swim', distance_m: 2000 }), act('b', '2026-12-19T09:00:00+02:00', { elevation_gain_m: 1085 })])
    expect(facts.join(' ')).toContain('40 lengths')
    expect(facts.join(' ')).toContain('1.0× Table Mountain')
  })
})

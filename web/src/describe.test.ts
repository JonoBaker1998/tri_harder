import { describe, expect, it } from 'vitest'
import { activityTitle, effortWord, poolRests, timeLabel } from './describe'
import type { Activity } from './types'

const base: Activity = {
  id: 'a', source: 'garmin', sport: 'run', name: 'München Laufen', start: '2026-11-18T16:51:50+01:00',
  duration_s: 1800, moving_s: null, distance_m: 5000, elevation_gain_m: null, avg_hr: null, max_hr: null,
  avg_speed_mps: 2.8, avg_power_w: null, laps: [], polyline: [],
}
const hr = { max_hr: 190, rest_hr: 51 }
const a = (o: Partial<Activity>): Activity => ({ ...base, ...o })

describe('effortWord (heart-rate reserve, max 190 / rest 51)', () => {
  it('maps average HR to an effort', () => {
    expect(effortWord(120, hr)).toBe('Recovery')   // < 134
    expect(effortWord(140, hr)).toBe('Aerobic')    // 134-148
    expect(effortWord(153, hr)).toBe('Tempo')      // 148-162
    expect(effortWord(170, hr)).toBe('Threshold')  // 162-176
    expect(effortWord(180, hr)).toBe('Hard')       // > 176
  })
  it('is null without HR or settings', () => {
    expect(effortWord(null, hr)).toBeNull()
    expect(effortWord(140, {})).toBeNull()
  })
})

describe('activityTitle', () => {
  it('uses the matched planned session title', () => {
    expect(activityTitle(a({ sport: 'swim' }), hr, 'Aerobic swim')).toBe('Aerobic swim')
  })
  it('describes runs and rides by effort and length', () => {
    expect(activityTitle(a({ avg_hr: 140 }), hr)).toBe('Aerobic run')
    expect(activityTitle(a({ avg_hr: 153 }), hr)).toBe('Tempo run')
    expect(activityTitle(a({ avg_hr: 140, duration_s: 80 * 60 }), hr)).toBe('Long aerobic run')
    expect(activityTitle(a({ sport: 'bike', avg_hr: 136 }), hr)).toBe('Aerobic ride')
    expect(activityTitle(a({ sport: 'bike', duration_s: 3 * 3600 }), hr)).toBe('Long ride')
    expect(activityTitle(a({ sport: 'bike' }), hr)).toBe('Ride')
  })
  it('names pool and open-water swims', () => {
    expect(activityTitle(a({ sport: 'swim' }), hr)).toBe('Pool swim')
    expect(activityTitle(a({ sport: 'swim', polyline: [[1, 2], [1, 3]] }), hr)).toBe('Open-water swim')
  })
  it('keeps the device name for other sports', () => {
    expect(activityTitle(a({ sport: 'other', name: 'Garmisch-Partenkirchen Wandern' }), hr)).toBe('Garmisch-Partenkirchen Wandern')
  })
})

describe('timeLabel', () => {
  it('shows swim time and pool time for swims with rests', () => {
    expect(timeLabel(a({ sport: 'swim', duration_s: 4309, moving_s: 1641 }))).toBe('27:21 swim · 1:11:49 pool')
    expect(timeLabel(a({ sport: 'swim', duration_s: 1800, moving_s: 1790 }))).toBe('30:00')
    expect(timeLabel(a({ duration_s: 1800 }))).toBe('30:00')
  })
})

describe('poolRests', () => {
  it('only for pool swims with real rest time', () => {
    expect(poolRests(a({ sport: 'swim', duration_s: 4309, moving_s: 1641 }))).toBe(true)
    expect(poolRests(a({ sport: 'swim', duration_s: 4370, moving_s: 4369, polyline: [[1, 2], [1, 3]] }))).toBe(false)
    expect(poolRests(a({ sport: 'swim', duration_s: 4309, moving_s: 1641, polyline: [[1, 2], [1, 3]] }))).toBe(false)
  })
})

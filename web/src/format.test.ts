import { describe, expect, it } from 'vitest'
import { activeSeconds, daysUntil, distance, duration, pace } from './format'

describe('format', () => {
  it('pace formats run 3.333 m/s as "5:00 /km"', () => {
    expect(pace(10 / 3, 'run')).toBe('5:00 /km')
  })
  it('swim pace per 100m and bike speed', () => {
    expect(pace(1, 'swim')).toBe('1:40 /100m')
    expect(pace(10, 'bike')).toBe('36.0 km/h')
    expect(pace(null, 'run')).toBe('—')
  })
  it('daysUntil', () => {
    expect(daysUntil('2027-10-24', '2026-11-25')).toBe(333)
    expect(daysUntil('2026-11-25', '2026-11-25')).toBe(0)
  })
  it('duration and distance', () => {
    expect(duration(3725)).toBe('1:02:05')
    expect(duration(1805)).toBe('30:05')
    expect(distance(8034.2)).toBe('8.03 km')
    expect(distance(null)).toBe('—')
  })
})

describe('activeSeconds', () => {
  it('counts only swimming time for swims, elapsed time otherwise', () => {
    expect(activeSeconds({ sport: 'swim', duration_s: 4500, moving_s: 1800 })).toBe(1800)
    expect(activeSeconds({ sport: 'swim', duration_s: 2400, moving_s: null })).toBe(2400)
    expect(activeSeconds({ sport: 'bike', duration_s: 3600, moving_s: 2700 })).toBe(3600)
  })
})

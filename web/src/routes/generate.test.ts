import { describe, expect, it } from 'vitest'
import { bearing, haversine } from './geo'
import { filterByLength, pickWaypointSets } from './generate'
import type { Poi } from './overpass'

const start = { lat: 52.36, lon: 4.885 }
// POIs placed by bearing/distance from start
function at(name: string, brg: number, m: number): Poi {
  const R = 6371000
  const d = m / R, b = (brg * Math.PI) / 180, la = (start.lat * Math.PI) / 180, lo = (start.lon * Math.PI) / 180
  const la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b))
  const lo2 = lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2))
  return { name, lat: (la2 * 180) / Math.PI, lon: (lo2 * 180) / Math.PI, kind: 'park' }
}
const pois: Poi[] = [
  at('Too close', 0, 300), at('Too far', 90, 9000),
  at('North park', 0, 2500), at('NE view', 40, 3000), at('East beach', 100, 2800),
  at('South museum', 180, 3200), at('West lake', 270, 2000), at('NW tower', 315, 3500),
]
const target = 10000

describe('geo', () => {
  it('haversine and bearing', () => {
    expect(haversine(start, at('x', 90, 1000))).toBeCloseTo(1000, -1)
    expect(bearing(start, at('x', 90, 1000))).toBeCloseTo(90, 0)
  })
})

describe('pickWaypointSets', () => {
  const sets = pickWaypointSets(start, pois, target, 3)
  it('respects distance band and 60° separation', () => {
    expect(sets.length).toBe(3)
    for (const set of sets) {
      expect(set.length).toBeGreaterThanOrEqual(1)
      expect(set.length).toBeLessThanOrEqual(3)
      for (const p of set) {
        const d = haversine(start, p)
        expect(d).toBeGreaterThanOrEqual(0.15 * target)
        expect(d).toBeLessThanOrEqual(0.4 * target)
      }
      for (let i = 0; i < set.length; i++) for (let j = i + 1; j < set.length; j++) {
        const diff = Math.abs(bearing(start, set[i]) - bearing(start, set[j])) % 360
        expect(Math.min(diff, 360 - diff)).toBeGreaterThanOrEqual(60)
      }
    }
  })
  it('orders each set by bearing and makes distinct sets', () => {
    for (const set of sets) {
      const b = set.map((p) => bearing(start, p))
      expect([...b].sort((x, y) => x - y)).toEqual(b)
    }
    expect(new Set(sets.map((s) => s.map((p) => p.name).join('|'))).size).toBe(3)
  })
  it('deterministic output', () => {
    expect(pickWaypointSets(start, [...pois].reverse(), target, 3)).toEqual(sets)
  })
  it('empty when nothing fits', () => {
    expect(pickWaypointSets(start, [pois[0], pois[1]], target, 3)).toEqual([])
  })
})

describe('pickWaypointSets quality', () => {
  it('prefers parks and water over other kinds at similar distance', () => {
    const mixed = [{ ...at('Arcade', 0, 3000), kind: 'amusement_arcade' }, { ...at('Big park', 20, 3300), kind: 'park' }]
    expect(pickWaypointSets(start, mixed, target, 1)[0][0].name).toBe('Big park')
  })
  it('does not reuse a place across sets when alternatives exist', () => {
    const names = pickWaypointSets(start, pois, target, 3).flat().map((p) => p.name)
    expect(new Set(names).size).toBe(names.length)
  })
})

describe('filterByLength', () => {
  it('drops 30% off', () => {
    const r = (distanceM: number) => ({ coords: [], distanceM, ascentM: 0 })
    expect(filterByLength([r(10000), r(11400), r(13000), r(7000)], 10000).map((x) => x.distanceM)).toEqual([10000, 11400])
  })
})

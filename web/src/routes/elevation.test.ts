import { describe, expect, it } from 'vitest'
import { elevationProfile } from './elevation'

describe('elevationProfile', () => {
  const coords = [[0, 0, 10], [0, 0.009, 20], [0, 0.018, 15]] // ~1 km steps along the equator
  it('gives cumulative km with elevation and position', () => {
    const p = elevationProfile(coords)
    expect(p).toHaveLength(3)
    expect(p[0]).toEqual({ km: 0, ele: 10, lat: 0, lon: 0 })
    expect(p[2].km).toBeCloseTo(2.0, 1)
    expect(p[1].ele).toBe(20)
  })
  it('returns nothing without elevation data', () => {
    expect(elevationProfile([[0, 0], [0, 0.01]])).toEqual([])
  })
  it('thins long routes but keeps the end', () => {
    const long = Array.from({ length: 2000 }, (_, i) => [0, i * 0.0001, i])
    const p = elevationProfile(long, 300)
    expect(p.length).toBeLessThanOrEqual(301)
    expect(p[p.length - 1].ele).toBe(1999)
  })
})

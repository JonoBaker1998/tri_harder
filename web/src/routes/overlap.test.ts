import { describe, expect, it } from 'vitest'
import { loopLabel, overlapRatio, rankLoops } from './overlap'

// Build [lat, lon] tracks from metre offsets around a start point (Langebaan-ish).
const O = { lat: -33.09, lon: 18.03 }
const M_LAT = 111_320, M_LON = 111_320 * Math.cos((O.lat * Math.PI) / 180)
const pt = (x: number, y: number) => [O.lat + y / M_LAT, O.lon + x / M_LON]
/** Straight legs between metre waypoints, one point every 50 m (like a real route geometry). */
function track(...wps: [number, number][]): number[][] {
  const out: number[][] = [pt(...wps[0])]
  for (let i = 1; i < wps.length; i++) {
    const [x0, y0] = wps[i - 1], [x1, y1] = wps[i]
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 50))
    for (let k = 1; k <= n; k++) out.push(pt(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n))
  }
  return out
}

describe('overlapRatio', () => {
  it('is about 0 for a clean square loop', () => {
    expect(overlapRatio(track([0, 0], [1000, 0], [1000, 1000], [0, 1000], [0, 0]), 0)).toBeLessThan(0.03)
  })
  it('is about 0.5 for a pure out-and-back (the way back is all repeat)', () => {
    const r = overlapRatio(track([0, 0], [2000, 0], [0, 0]), 0)
    expect(r).toBeGreaterThan(0.45)
    expect(r).toBeLessThan(0.55)
  })
  it('counts the repeated stem of a lollipop', () => {
    // 1 km stem out, 4 km square loop, 1 km stem back: 1 of 6 km is repeated
    const r = overlapRatio(track([0, 0], [1000, 0], [2000, 0], [2000, 1000], [1000, 1000], [1000, 0], [0, 0]), 0)
    expect(r).toBeGreaterThan(0.12)
    expect(r).toBeLessThan(0.22)
  })
  it('ignores a short shared stretch near home (a cul-de-sac)', () => {
    const coords = track([0, 0], [300, 0], [1300, 0], [1300, 1000], [300, 1000], [300, 0], [0, 0])
    expect(overlapRatio(coords, 0)).toBeGreaterThan(0.04)
    expect(overlapRatio(coords, 400)).toBeLessThan(0.02)
  })
  it('does not flag a parallel street 80 m away', () => {
    expect(overlapRatio(track([0, 0], [2000, 0], [2000, 80], [0, 80], [0, 0]), 0)).toBeLessThan(0.03)
  })
})

describe('rankLoops', () => {
  it('drops loops over the limit, sorts cleanest first, keeps n', () => {
    const r = rankLoops([{ id: 'a', overlap: 0.15 }, { id: 'b', overlap: 0.3 }, { id: 'c', overlap: 0.02 }, { id: 'd', overlap: 0.1 }], 2)
    expect(r.map((x) => x.id)).toEqual(['c', 'd'])
  })
  it('keeps the least-bad one when every loop doubles back', () => {
    expect(rankLoops([{ id: 'a', overlap: 0.4 }, { id: 'b', overlap: 0.3 }], 3).map((x) => x.id)).toEqual(['b'])
  })
})

describe('loopLabel', () => {
  it('reads nicely', () => {
    expect(loopLabel(0.03)).toBe('Clean loop ✓')
    expect(loopLabel(0.152)).toBe('15% doubled back')
  })
})

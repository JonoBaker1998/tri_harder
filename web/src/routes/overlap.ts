// How much of a loop doubles back on itself: the share of its distance that re-runs road it already covered.
// Pure geometry on the route's points; no extra API calls.

const STEP_M = 10 // resample spacing
const CELL_M = 15 // grid cell; a 3×3 neighbourhood matches anything within ~15–30 m (same road, not the next street)
const RECENT_M = 80 // ignore what you covered in the last 80 m (you're always next to where you just were)
export const MAX_OVERLAP = 0.2

/** coords are [lat, lon, ...]. ignoreEndsM skips the first/last stretch (a cul-de-sac home street is unavoidable). */
export function overlapRatio(coords: number[][], ignoreEndsM = 400): number {
  if (coords.length < 2) return 0
  const lat0 = coords[0][0]
  const mLat = 111_320, mLon = 111_320 * Math.cos((lat0 * Math.PI) / 180)
  const xy = coords.map(([la, lo]) => [(lo - coords[0][1]) * mLon, (la - lat0) * mLat])

  // Resample every STEP_M along the line, remembering distance from the start.
  const samples: { x: number; y: number; d: number }[] = [{ x: xy[0][0], y: xy[0][1], d: 0 }]
  let along = 0, carry = 0
  for (let i = 1; i < xy.length; i++) {
    const [x0, y0] = xy[i - 1], [x1, y1] = xy[i]
    const len = Math.hypot(x1 - x0, y1 - y0)
    let t = STEP_M - carry
    while (t <= len) {
      samples.push({ x: x0 + ((x1 - x0) * t) / len, y: y0 + ((y1 - y0) * t) / len, d: along + t })
      t += STEP_M
    }
    carry = (carry + len) % STEP_M
    along += len
  }
  const total = along
  const recent = Math.ceil(RECENT_M / STEP_M)
  const first = new Map<string, number>()
  let counted = 0, repeated = 0
  samples.forEach((s, i) => {
    if (s.d < ignoreEndsM || s.d > total - ignoreEndsM) return
    const cx = Math.floor(s.x / CELL_M), cy = Math.floor(s.y / CELL_M)
    let seenBefore = false
    for (let dx = -1; dx <= 1 && !seenBefore; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const j = first.get(`${cx + dx},${cy + dy}`)
        if (j !== undefined && j < i - recent) { seenBefore = true; break }
      }
    counted++
    if (seenBefore) repeated++
    const key = `${cx},${cy}`
    if (!first.has(key)) first.set(key, i)
  })
  return counted ? repeated / counted : 0
}

/** Cleanest first, dropping loops over the limit, but always keep the least-bad one. */
export function rankLoops<T extends { overlap: number }>(loops: T[], n: number, max = MAX_OVERLAP): T[] {
  const sorted = [...loops].sort((a, b) => a.overlap - b.overlap)
  const ok = sorted.filter((l) => l.overlap <= max)
  return (ok.length ? ok : sorted.slice(0, 1)).slice(0, n)
}

export function loopLabel(overlap: number): string {
  return overlap < 0.05 ? 'Clean loop ✓' : `${Math.round(overlap * 100)}% doubled back`
}

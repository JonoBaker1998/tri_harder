import { angleBetween, bearing, haversine, type LatLon } from './geo'
import type { Poi } from './overpass'
import type { RouteResult } from './ors'

const MIN_SEP = 60 // degrees between waypoints, so the loop opens up instead of doubling back
const MAX_SEP = 150 // ...but not on opposite sides of the start (that makes a figure-of-eight)

const SCENIC = new Set(['park', 'nature_reserve', 'garden', 'water', 'beach', 'wood', 'peak', 'viewpoint'])
const LANDMARK = new Set(['attraction', 'castle', 'monument', 'ruins', 'fort', 'memorial'])
const kindPenalty = (kind: string) => (SCENIC.has(kind) ? 0 : LANDMARK.has(kind) ? 0.15 : 0.4)

/**
 * Choose up to `n` distinct waypoint sets (1–2 POIs each) for discovery loops of about `targetM`.
 * Candidates sit 15–40% of the target distance from the start; green/blue places beat landmarks, which beat
 * anything else; a place is used in at most one set. Deterministic for the same input.
 */
export function pickWaypointSets(start: LatLon, pois: Poi[], targetM: number, n = 3): Poi[][] {
  const ideal = 0.3 * targetM
  const cands = pois
    .map((p) => ({ p, d: haversine(start, p), b: bearing(start, p) }))
    .filter((c) => c.d >= 0.15 * targetM && c.d <= 0.4 * targetM)
    .map((c) => ({ ...c, score: Math.abs(c.d - ideal) / ideal + kindPenalty(c.p.kind) }))
    .sort((x, y) => x.score - y.score || x.p.name.localeCompare(y.p.name))

  const sets: Poi[][] = []
  const used = new Set<string>()
  for (const seed of cands) {
    if (sets.length >= n) break
    if (used.has(seed.p.name)) continue
    const chosen = [seed]
    for (const c of cands) {
      if (chosen.length >= 2) break
      if (c === seed || used.has(c.p.name)) continue
      if (chosen.every((x) => angleBetween(x.b, c.b) >= MIN_SEP && angleBetween(x.b, c.b) <= MAX_SEP)) chosen.push(c)
    }
    chosen.forEach((c) => used.add(c.p.name))
    sets.push(chosen.sort((x, y) => x.b - y.b).map((c) => c.p))
  }
  return sets
}

export function filterByLength<T extends RouteResult>(routes: T[], targetM: number, tol = 0.15): T[] {
  return routes.filter((r) => Math.abs(r.distanceM - targetM) / targetM <= tol)
}

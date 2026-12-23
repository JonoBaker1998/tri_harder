// OpenRouteService, run by HeiGIT (free key: account.heigit.org). Coordinates are [lon, lat] on the wire.
import type { LatLon } from './geo'

export type RouteSport = 'run' | 'road' | 'gravel'
export const PROFILE: Record<RouteSport, string> = { run: 'foot-walking', road: 'cycling-road', gravel: 'cycling-mountain' }

export interface RouteResult { coords: number[][]; distanceM: number; ascentM: number }

async function directions(profile: string, key: string, body: Record<string, unknown>): Promise<RouteResult> {
  const r = await fetch(`https://api.heigit.org/openrouteservice/v2/directions/${profile}/geojson`, {
    method: 'POST',
    headers: { Authorization: key, 'Content-Type': 'application/json', Accept: 'application/geo+json' },
    body: JSON.stringify({ elevation: true, instructions: false, ...body }),
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) {
    const msg = data?.error?.message ?? data?.error ?? `HTTP ${r.status}`
    throw new Error(r.status === 403 || r.status === 401 ? 'OpenRouteService rejected the API key' : `Routing failed: ${msg}`)
  }
  const f = data.features[0]
  return {
    coords: f.geometry.coordinates.map(([lon, lat, ele]: number[]) => (ele != null ? [lat, lon, Math.round(ele)] : [lat, lon])),
    distanceM: f.properties.summary.distance,
    ascentM: f.properties.ascent ?? 0,
  }
}

export function roundTrip(start: LatLon, sport: RouteSport, lengthM: number, seed: number, key: string) {
  return directions(PROFILE[sport], key, {
    coordinates: [[start.lon, start.lat]],
    options: { round_trip: { length: Math.round(lengthM), points: 5, seed } },
  })
}

export function viaPoints(points: LatLon[], sport: RouteSport, key: string) {
  return directions(PROFILE[sport], key, { coordinates: points.map((p) => [p.lon, p.lat]) })
}

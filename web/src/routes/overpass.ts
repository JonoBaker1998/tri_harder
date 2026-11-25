// Named, interesting places near the start, from OpenStreetMap via the free Overpass API.
import type { LatLon } from './geo'

export interface Poi { name: string; lat: number; lon: number; kind: string }

const SCENIC_KINDS = ['park', 'nature_reserve', 'garden', 'water', 'beach', 'wood', 'peak', 'viewpoint']
const KIND_TAGS = ['leisure', 'tourism', 'natural', 'historic', 'waterway'] as const

export function overpassQuery(start: LatLon, radiusM: number): string {
  const a = `(around:${Math.round(radiusM)},${start.lat},${start.lon})`
  return `[out:json][timeout:25];
(
  nwr${a}["leisure"~"^(park|nature_reserve|garden)$"]["name"];
  nwr${a}["tourism"~"^(viewpoint|attraction)$"]["name"];
  nwr${a}["natural"~"^(beach|peak|water|wood)$"]["name"];
  nwr${a}["historic"~"^(castle|monument|ruins|memorial|fort)$"]["name"];
);
out center 800;`
}

export async function findPois(start: LatLon, radiusM: number): Promise<Poi[]> {
  let r: Response | null = null
  for (const wait of [0, 2000, 5000]) {
    if (wait) await new Promise((res) => setTimeout(res, wait))
    r = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      body: new URLSearchParams({ data: overpassQuery(start, radiusM) }),
    })
    if (r.ok || ![429, 502, 503, 504].includes(r.status)) break // only retry when the server is busy
  }
  if (!r?.ok) throw new Error(`Couldn't load places of interest — the free OpenStreetMap server is busy (HTTP ${r?.status}). Plain loops still work; try again in a minute.`)
  const data = await r.json()
  const seen = new Set<string>()
  const out: Poi[] = []
  for (const e of data.elements ?? []) {
    const lat = e.lat ?? e.center?.lat
    const lon = e.lon ?? e.center?.lon
    const name = e.tags?.name
    if (lat == null || lon == null || !name || seen.has(name)) continue
    seen.add(name)
    const values = KIND_TAGS.map((t) => e.tags[t]).filter(Boolean) as string[]
    out.push({ name, lat, lon, kind: values.find((v) => SCENIC_KINDS.includes(v)) ?? values[0] ?? 'place' })
  }
  return out
}

export interface Place { name: string; lat: number; lon: number }

/** Place search via Nominatim (called on submit only, to respect its 1 request/second policy). */
export async function searchPlace(q: string): Promise<Place[]> {
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(q)}`)
  if (!r.ok) throw new Error('Place search failed')
  return (await r.json()).map((p: { display_name: string; lat: string; lon: string }) => ({ name: p.display_name, lat: +p.lat, lon: +p.lon }))
}

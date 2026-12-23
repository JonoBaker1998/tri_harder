// Distance/elevation profile of a route ([lat, lon, ele] points) for the elevation chart.
import { haversine } from './geo'

export interface ProfilePoint { km: number; ele: number; lat: number; lon: number }

export function elevationProfile(coords: number[][], maxPoints = 300): ProfilePoint[] {
  if (!coords.length || coords.some((c) => c[2] == null)) return []
  const out: ProfilePoint[] = []
  let m = 0
  coords.forEach(([lat, lon, ele], i) => {
    if (i) m += haversine({ lat: coords[i - 1][0], lon: coords[i - 1][1] }, { lat, lon })
    out.push({ km: +(m / 1000).toFixed(3), ele, lat, lon })
  })
  if (out.length <= maxPoints) return out
  const step = out.length / maxPoints
  const thin = Array.from({ length: maxPoints }, (_, i) => out[Math.floor(i * step)])
  thin.push(out[out.length - 1])
  return thin
}

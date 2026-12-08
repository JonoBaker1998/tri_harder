export interface ManualForm {
  sport: string; date: string; time: string; duration: string; swim: string; distance: string; hr: string; name: string
}

const num = (s: string): number | undefined => {
  const t = s.trim().replace(',', '.')
  return t === '' ? undefined : Number(t)
}

/** Form strings → POST /api/activities payload. The server validates. */
export function toPayload(f: ManualForm): Record<string, string | number> {
  const out: Record<string, string | number | undefined> = {
    sport: f.sport, date: f.date, time: f.time || undefined,
    duration_min: num(f.duration),
    swim_min: f.sport === 'swim' ? num(f.swim) : undefined,
    distance_km: num(f.distance), avg_hr: num(f.hr), name: f.name.trim() || undefined,
  }
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as Record<string, string | number>
}

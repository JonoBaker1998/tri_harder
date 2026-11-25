// ISO week helpers on YYYY-MM-DD strings (UTC arithmetic, no DST surprises). Mirrors tri/weeks.py.
const DAY = 86_400_000
const toMs = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))
const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export function addDays(iso: string, n: number): string {
  return toIso(toMs(iso) + n * DAY)
}

export function isoWeek(iso: string): string {
  const ms = toMs(iso)
  const dow = (new Date(ms).getUTCDay() + 6) % 7 // Mon=0
  const thursday = ms + (3 - dow) * DAY
  const year = new Date(thursday).getUTCFullYear()
  const week = Math.floor((thursday - Date.UTC(year, 0, 1)) / DAY / 7) + 1
  return `${year}-W${String(week).padStart(2, '0')}`
}

export function weekBounds(week: string): [string, string] {
  const [y, w] = week.split('-W').map(Number)
  const jan4 = Date.UTC(y, 0, 4)
  const mondayW1 = jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * DAY
  const monday = mondayW1 + (w - 1) * 7 * DAY
  return [toIso(monday), toIso(monday + 6 * DAY)]
}

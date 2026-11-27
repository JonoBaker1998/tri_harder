import type { Sport } from './types'

const pad = (n: number) => String(n).padStart(2, '0')

export function duration(seconds: number | null | undefined): string {
  if (seconds == null) return '—'
  const s = Math.round(seconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`
}

export function minutes(min: number): string {
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return h ? `${h}h${m ? ` ${m}m` : ''}` : `${m}m`
}

export function distance(m: number | null | undefined): string {
  if (m == null) return '—'
  return m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`
}

function minSec(totalSeconds: number): string {
  const s = Math.round(totalSeconds)
  return `${Math.floor(s / 60)}:${pad(s % 60)}`
}

export function pace(mps: number | null | undefined, sport: Sport | string): string {
  if (!mps) return '—'
  if (sport === 'run') return `${minSec(1000 / mps)} /km`
  if (sport === 'swim') return `${minSec(100 / mps)} /100m`
  return `${(mps * 3.6).toFixed(1)} km/h`
}

/** Whole days from `today` to `iso` (both YYYY-MM-DD), using UTC dates to avoid DST drift. */
export function daysUntil(iso: string, today: string): number {
  const d = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))
  return Math.round((d(iso) - d(today)) / 86_400_000)
}

export function todayIso(): string {
  const n = new Date()
  return `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`
}

export function niceDate(iso: string): string {
  return new Date(iso.slice(0, 10) + 'T12:00:00').toLocaleDateString(undefined, {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  })
}

export const SPORT_LABEL: Record<string, string> = {
  swim: 'Swim', bike: 'Bike', run: 'Run', strength: 'Strength', other: 'Other',
}

/** Training time: swims count only time swimming (pool rests excluded); other sports count elapsed time. */
export function activeSeconds(a: { sport: Sport; duration_s: number; moving_s: number | null }): number {
  return a.sport === 'swim' && a.moving_s ? a.moving_s : a.duration_s
}

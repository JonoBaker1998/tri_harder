// Mirrors tri/model.py and tri/bundle.py.
export type Sport = 'swim' | 'bike' | 'run' | 'strength' | 'other'

export interface Activity {
  id: string
  source: 'garmin' | 'file' | 'strava' | 'manual'
  sport: Sport
  name: string
  start: string
  duration_s: number
  moving_s: number | null
  distance_m: number | null
  elevation_gain_m: number | null
  avg_hr: number | null
  max_hr: number | null
  avg_speed_mps: number | null
  avg_power_w: number | null
  laps: Record<string, unknown>[]
  polyline: [number, number][]
}

export interface Session {
  id: string
  date: string
  sport: Sport
  type: string
  title: string
  duration_min: number
  distance_km: number | null
  intensity: number
  description: string
}

export interface Phase { name: string; start: string; end: string; focus: string }
export interface Plan { goal_race_id: string | null; phases: Phase[]; sessions: Session[] }

export interface Race {
  id: string
  name: string
  date: string
  location: string
  distance: string
  priority: 'A' | 'B' | 'C'
  url: string
  notes: string
  date_confirmed: boolean
}

export interface Proposal {
  id: string
  created: string
  kind: 'add' | 'remove' | 'modify' | 'replace_week' | 'replace_plan'
  target: string | null
  payload: Record<string, any>
  reason: string
  status: 'pending' | 'accepted' | 'rejected'
  decided_at: string | null
}

export interface HomeBase { name: string; lat: number; lon: number }

export interface Settings {
  max_hr?: number
  rest_hr?: number
  home_bases?: HomeBase[]
  last_sync?: string
  [k: string]: unknown
}

export interface FitnessPoint { date: string; load: number; ctl: number; atl: number; tsb: number }
export interface WeekCompliance {
  week: string
  by_sport: Record<string, { planned_min: number; actual_min: number }>
  compliance: number | null
}
export interface OnTrack { status: 'green' | 'amber' | 'red' | 'unknown'; compliance: number | null; tsb: number; reasons: string[] }
export type SessionStatus = 'done' | 'partial' | 'missed' | 'upcoming'

export interface Bundle {
  generated: string
  today: string
  settings: Settings
  activities: Activity[]
  plan: Plan
  races: Race[]
  proposals: Record<string, Proposal[]>
  reviews: Record<string, string>
  notes: Record<string, string>
  garmin_pushed?: Record<string, { workout_id: number; schedule_id: number | null; url: string }>
  metrics: {
    fitness: FitnessPoint[]
    weeks: WeekCompliance[]
    sessions: Record<string, { status: SessionStatus; activity_id: string | null }>
    extras: string[]
    on_track: OnTrack
  }
}

import { describe, expect, it } from 'vitest'
import { toPayload } from './manual'

describe('toPayload', () => {
  it('turns form strings into the API payload, dropping empty fields', () => {
    expect(toPayload({ sport: 'swim', date: '2026-11-30', time: '20:00', duration: '45', swim: '30', distance: '1.8', hr: '', name: ' Forgot watch ' }))
      .toEqual({ sport: 'swim', date: '2026-11-30', time: '20:00', duration_min: 45, swim_min: 30, distance_km: 1.8, name: 'Forgot watch' })
  })
  it('accepts a comma as decimal separator and ignores swim time for other sports', () => {
    expect(toPayload({ sport: 'run', date: '2026-12-08', time: '', duration: '35', swim: '20', distance: '5,5', hr: '140', name: '' }))
      .toEqual({ sport: 'run', date: '2026-12-08', duration_min: 35, distance_km: 5.5, avg_hr: 140 })
  })
})

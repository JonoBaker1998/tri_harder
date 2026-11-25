import { describe, expect, it } from 'vitest'
import { addDays, isoWeek, weekBounds } from './weeks'

describe('weeks', () => {
  it('matches python iso_week at year edges', () => {
    expect(isoWeek('2026-12-31')).toBe('2026-W53')
    expect(isoWeek('2027-01-03')).toBe('2026-W53')
    expect(isoWeek('2027-01-04')).toBe('2027-W01')
    expect(isoWeek('2026-11-25')).toBe('2026-W48')
  })
  it('weekBounds', () => {
    expect(weekBounds('2026-W53')).toEqual(['2026-12-28', '2027-01-03'])
    expect(weekBounds('2026-W48')).toEqual(['2026-11-23', '2026-11-29'])
  })
  it('addDays', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })
})

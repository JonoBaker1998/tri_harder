import { describe, expect, it } from 'vitest'
import { describeProposal, groupByWeek } from './plan'
import type { Plan, Proposal, Session } from './types'

const s = (id: string, date: string, extra: Partial<Session> = {}): Session => ({
  id, date, sport: 'run', type: 'easy', title: id, duration_min: 45, distance_km: null, intensity: 2, description: '', ...extra,
})
const p = (kind: Proposal['kind'], target: string | null, payload: Record<string, unknown> = {}): Proposal => ({
  id: 'p', created: '', kind, target, payload, reason: 'r', status: 'pending', decided_at: null,
})
const plan: Plan = { goal_race_id: null, phases: [], sessions: [s('a', '2026-12-31'), s('b', '2027-01-04')] }

describe('groupByWeek', () => {
  it('puts 2026-12-31 in 2026-W53', () => {
    const g = groupByWeek(plan.sessions)
    expect([...g.keys()]).toEqual(['2026-W53', '2027-W01'])
    expect(g.get('2026-W53')!.map((x) => x.id)).toEqual(['a'])
  })
})

describe('describeProposal', () => {
  it('modify returns before and after', () => {
    const d = describeProposal(p('modify', 'a', { duration_min: 30 }), plan)
    expect(d.before?.duration_min).toBe(45)
    expect((d.after as Session).duration_min).toBe(30)
    expect(d.title).toMatch(/Change/)
  })
  it('remove of a missing session says so', () => {
    expect(describeProposal(p('remove', 'ghost'), plan).missing).toBe(true)
  })
  it('replace_week lists new sessions and the week', () => {
    const d = describeProposal(p('replace_week', null, { week: '2027-W01', sessions: [s('n', '2027-01-05')] }), plan)
    expect(d.title).toContain('2027-W01')
    expect((d.after as Session[]).map((x) => x.id)).toEqual(['n'])
    expect(d.replaced!.map((x) => x.id)).toEqual(['b'])
  })
})

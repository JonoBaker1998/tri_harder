import type { Plan, Proposal, Session } from './types'
import { isoWeek, weekBounds } from './weeks'

export function groupByWeek(sessions: Session[]): Map<string, Session[]> {
  const out = new Map<string, Session[]>()
  for (const s of [...sessions].sort((a, b) => a.date.localeCompare(b.date))) {
    const w = isoWeek(s.date)
    if (!out.has(w)) out.set(w, [])
    out.get(w)!.push(s)
  }
  return out
}

export interface ProposalView {
  title: string
  before?: Session
  after?: Session | Session[]
  replaced?: Session[]
  missing?: boolean
}

export function describeProposal(p: Proposal, plan: Plan): ProposalView {
  const target = plan.sessions.find((s) => s.id === p.target)
  switch (p.kind) {
    case 'add':
      return { title: 'Add a session', after: p.payload as Session }
    case 'remove':
      return { title: 'Remove a session', before: target, missing: !target }
    case 'modify':
      return { title: 'Change a session', before: target, after: target ? { ...target, ...p.payload, id: target.id } as Session : undefined, missing: !target }
    case 'replace_week': {
      const week = String(p.payload.week)
      const [mon, sun] = weekBounds(week)
      return {
        title: `New sessions for ${week}`,
        after: (p.payload.sessions ?? []) as Session[],
        replaced: plan.sessions.filter((s) => s.date >= mon && s.date <= sun),
      }
    }
    case 'replace_plan': {
      const next = p.payload as Plan
      return { title: `New training plan (${next.phases?.length ?? 0} phases, ${next.sessions?.length ?? 0} sessions)`, after: next.sessions ?? [], replaced: plan.sessions }
    }
  }
}

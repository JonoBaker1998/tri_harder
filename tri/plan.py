"""Apply Claude's proposals to the plan — only when the athlete accepts them."""
from __future__ import annotations

import copy

from .model import Plan, Proposal, Session
from .store import Store
from .weeks import week_bounds


class ProposalError(Exception):
    pass


def _find(plan: Plan, sid: str | None) -> int:
    for i, s in enumerate(plan.sessions):
        if s.id == sid:
            return i
    raise ProposalError(f"Session '{sid}' is no longer in the plan")


def apply_proposal(plan: Plan, p: Proposal) -> Plan:
    out = copy.deepcopy(plan)
    if p.kind == "add":
        out.sessions.append(Session.from_dict(p.payload))
    elif p.kind == "remove":
        del out.sessions[_find(out, p.target)]
    elif p.kind == "modify":
        i = _find(out, p.target)
        merged = {**out.sessions[i].to_dict(), **{k: v for k, v in p.payload.items() if k != "id"}}
        out.sessions[i] = Session.from_dict(merged)
    elif p.kind == "replace_week":
        mon, sun = (d.isoformat() for d in week_bounds(p.payload["week"]))
        out.sessions = [s for s in out.sessions if not (mon <= s.date <= sun)]
        out.sessions += [Session.from_dict(s) for s in p.payload.get("sessions", [])]
    elif p.kind == "replace_plan":
        out = Plan.from_dict(p.payload)
    else:
        raise ProposalError(f"Unknown proposal kind '{p.kind}'")
    out.sessions.sort(key=lambda s: s.date)
    return out


def decide(store: Store, week: str, proposal_id: str, accept: bool, now: str) -> Proposal:
    proposals = store.proposals(week)
    p = next((x for x in proposals if x.id == proposal_id), None)
    if p is None:
        raise ProposalError(f"No proposal '{proposal_id}' in {week}")
    if p.status != "pending":
        raise ProposalError(f"Proposal already {p.status}")
    if accept:
        store.save_plan(apply_proposal(store.plan(), p))  # raises before anything is written
    p.status = "accepted" if accept else "rejected"
    p.decided_at = now
    store.save_proposals(week, proposals)
    return p

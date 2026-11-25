"""Validate files written by Claude Code commands before the app reads them."""
from __future__ import annotations

import json

from .model import PROPOSAL_KINDS, SESSION_TYPES, SPORTS, Plan
from .store import Store
from .weeks import week_bounds

SESSION_FIELDS = ("id", "date", "sport", "type", "title", "duration_min")


def _session_errors(s: dict, where: str, week: str | None = None) -> list[str]:
    errs = [f"{where}: session missing '{f}'" for f in SESSION_FIELDS if f not in s]
    if s.get("sport") not in SPORTS:
        errs.append(f"{where}: sport '{s.get('sport')}' not one of {SPORTS}")
    if s.get("type") not in SESSION_TYPES:
        errs.append(f"{where}: type '{s.get('type')}' not one of {SESSION_TYPES}")
    if week and "date" in s:
        mon, sun = (d.isoformat() for d in week_bounds(week))
        if not mon <= s["date"] <= sun:
            errs.append(f"{where}: session {s.get('id')} dated {s['date']} is outside {week}")
    return errs


def validate(store: Store) -> list[str]:
    errors: list[str] = []
    try:
        all_props = store.all_proposals()
    except (json.JSONDecodeError, TypeError) as e:
        return [f"proposals: unreadable JSON ({e})"]
    for week, props in all_props.items():
        seen: set[str] = set()
        for p in props:
            where = f"proposals/{week}.json {p.id}"
            if p.id in seen:
                errors.append(f"{where}: duplicate id")
            seen.add(p.id)
            if p.kind not in PROPOSAL_KINDS:
                errors.append(f"{where}: kind '{p.kind}' not one of {PROPOSAL_KINDS}")
                continue
            if p.kind in ("remove", "modify") and not p.target:
                errors.append(f"{where}: {p.kind} needs a target session id")
            if p.kind == "add":
                errors += _session_errors(p.payload, where)
            if p.kind == "replace_week":
                w = p.payload.get("week")
                if not w:
                    errors.append(f"{where}: replace_week needs payload.week")
                for s in p.payload.get("sessions", []):
                    errors += _session_errors(s, where, w)
            if p.kind == "replace_plan":
                try:
                    Plan.from_dict(p.payload)
                except TypeError as e:
                    errors.append(f"{where}: invalid plan ({e})")
                for s in p.payload.get("sessions", []):
                    errors += _session_errors(s, where)
    return errors

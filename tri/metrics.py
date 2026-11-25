"""Deterministic training analysis: load, fitness/fatigue, plan matching, compliance, on-track."""
from __future__ import annotations

from datetime import date, timedelta
from math import exp

from .model import Activity, Plan, Session
from .weeks import iso_week, next_week, previous_week, week_bounds

# Load per minute when heart rate can't be used (rough intensity-weighted minutes).
SPORT_FACTOR = {"run": 1.0, "bike": 0.8, "swim": 0.9, "strength": 0.6, "other": 0.5}
CTL_DAYS, ATL_DAYS = 42, 7
DONE_RATIO = 0.8
GREEN, AMBER = 0.85, 0.65
OVERREACH_TSB = -30


def activity_load(a: Activity, settings: dict) -> float:
    minutes = a.duration_s / 60
    mx, rest = settings.get("max_hr"), settings.get("rest_hr")
    if a.avg_hr and mx and rest and mx > rest:
        r = min(max((a.avg_hr - rest) / (mx - rest), 0.0), 1.0)
        return minutes * r * 0.64 * exp(1.92 * r)  # Banister TRIMP
    return minutes * SPORT_FACTOR.get(a.sport, SPORT_FACTOR["other"])


def fitness_series(activities: list[Activity], settings: dict, end: date, days: int = 180) -> list[dict]:
    daily: dict[str, float] = {}
    for a in activities:
        daily[a.date] = daily.get(a.date, 0.0) + activity_load(a, settings)
    # Warm up the averages from the first activity (or the window start) so early values are meaningful.
    window_start = end - timedelta(days=days - 1)
    first = min((date.fromisoformat(d) for d in daily), default=window_start)
    d = min(first, window_start)
    k_ctl, k_atl = 1 - exp(-1 / CTL_DAYS), 1 - exp(-1 / ATL_DAYS)
    ctl = atl = 0.0
    out = []
    while d <= end:
        load = daily.get(d.isoformat(), 0.0)
        ctl += k_ctl * (load - ctl)
        atl += k_atl * (load - atl)
        if d >= window_start:
            out.append({"date": d.isoformat(), "load": round(load, 1), "ctl": round(ctl, 1),
                        "atl": round(atl, 1), "tsb": round(ctl - atl, 1)})
        d += timedelta(days=1)
    return out


def _shift(day: str, n: int) -> str:
    return (date.fromisoformat(day) + timedelta(days=n)).isoformat()


def match_sessions(plan: Plan, activities: list[Activity], today: date) -> dict:
    used: set[str] = set()
    matched: dict[str, Activity] = {}
    for offsets in ((0,), (-1, 1)):
        for s in plan.sessions:
            if s.id in matched or s.type == "rest":
                continue
            for off in offsets:
                day = _shift(s.date, off)
                cand = next((a for a in activities if a.id not in used and a.sport == s.sport and a.date == day), None)
                if cand:
                    matched[s.id] = cand
                    used.add(cand.id)
                    break
    sessions = {}
    for s in plan.sessions:
        a = matched.get(s.id)
        if a:
            status = "done" if a.duration_s / 60 >= DONE_RATIO * s.duration_min else "partial"
        elif s.type == "rest":
            status = "done" if s.date < today.isoformat() else "upcoming"
        else:
            status = "missed" if s.date < today.isoformat() else "upcoming"
        sessions[s.id] = {"status": status, "activity_id": a.id if a else None}
    extras = [a.id for a in activities if a.id not in used]
    return {"sessions": sessions, "extras": extras}


def _in_week(day: str, week: str) -> bool:
    mon, sun = week_bounds(week)
    return mon.isoformat() <= day <= sun.isoformat()


def _week_totals(plan: Plan, activities: list[Activity], weeks: list[str], match: dict) -> tuple[float, float]:
    by_id = {a.id: a for a in activities}
    planned = done = 0.0
    for s in plan.sessions:
        if s.type == "rest" or not any(_in_week(s.date, w) for w in weeks):
            continue
        planned += s.duration_min
        aid = match["sessions"][s.id]["activity_id"]
        if aid:
            done += min(by_id[aid].duration_s / 60, s.duration_min)
    return planned, done


def week_compliance(plan: Plan, activities: list[Activity], week: str, match: dict | None = None) -> dict:
    match = match or match_sessions(plan, activities, week_bounds(week)[1] + timedelta(days=1))
    by_sport: dict[str, dict] = {}
    for s in plan.sessions:
        if _in_week(s.date, week) and s.type != "rest":
            by_sport.setdefault(s.sport, {"planned_min": 0, "actual_min": 0})["planned_min"] += s.duration_min
    for a in activities:
        if _in_week(a.date, week):
            by_sport.setdefault(a.sport, {"planned_min": 0, "actual_min": 0})["actual_min"] += round(a.duration_s / 60)
    planned, done = _week_totals(plan, activities, [week], match)
    return {"week": week, "by_sport": by_sport, "compliance": round(done / planned, 3) if planned else None}


def on_track(plan: Plan, activities: list[Activity], settings: dict, today: date) -> dict:
    last = previous_week(iso_week(today))
    weeks = [previous_week(last), last]
    match = match_sessions(plan, activities, today)
    planned, done = _week_totals(plan, activities, weeks, match)
    series = fitness_series(activities, settings, today, days=1)
    tsb = series[-1]["tsb"] if series else 0.0
    if not planned:
        return {"status": "unknown", "compliance": None, "tsb": tsb,
                "reasons": ["no planned sessions in the last two weeks"]}
    comp = done / planned
    status = "green" if comp >= GREEN else "amber" if comp >= AMBER else "red"
    reasons = [f"{round(comp * 100)}% of planned training done over {weeks[0]}–{weeks[1]}"]
    if tsb < OVERREACH_TSB:
        reasons.append("overreaching")
        if status == "green":
            status = "amber"
    return {"status": status, "compliance": round(comp, 3), "tsb": tsb, "reasons": reasons}


def week_summary(store, week: str, today: date) -> dict:
    """Compact JSON for Claude Code commands. Never includes Strava-sourced data."""
    activities = [a for a in store.activities() if a.source != "strava"]
    settings = {k: v for k, v in store.settings().items() if not k.startswith("secret")}
    plan = store.plan()
    match = match_sessions(plan, activities, today)
    mon, sun = week_bounds(week)
    nxt = next_week(week)

    def sessions_in(w: str) -> list[dict]:
        return [{**s.to_dict(), **match["sessions"][s.id]} for s in plan.sessions if _in_week(s.date, w)]

    return {
        "week": week,
        "range": [mon.isoformat(), sun.isoformat()],
        "today": today.isoformat(),
        "athlete": settings,
        "compliance": week_compliance(plan, activities, week, match),
        "sessions": sessions_in(week),
        "next_week": {"week": nxt, "sessions": sessions_in(nxt)},
        "activities": [
            {**{k: v for k, v in a.to_dict().items() if k != "polyline"}, "load": round(activity_load(a, settings), 1),
             "matched": a.id not in match["extras"]}
            for a in activities if _in_week(a.date, week)
        ],
        "fitness": fitness_series(activities, settings, min(today, sun), days=14),
        "on_track": on_track(plan, activities, settings, today),
        "goal_race_id": plan.goal_race_id,
        "phases": [p.to_dict() for p in plan.phases],
        "races": [r.to_dict() for r in store.races() if r.date >= today.isoformat()],
    }

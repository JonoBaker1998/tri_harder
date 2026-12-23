"""Everything the web app shows, as one JSON-able dict (data + precomputed metrics)."""
from __future__ import annotations

from datetime import date, datetime, timedelta
from math import asin, cos, radians, sin, sqrt

from .metrics import fitness_series, match_sessions, on_track, week_compliance
from .weeks import iso_week, next_week, previous_week


def haversine_m(a: list[float], b: list[float]) -> float:
    la1, lo1, la2, lo2 = map(radians, (a[0], a[1], b[0], b[1]))
    h = sin((la2 - la1) / 2) ** 2 + cos(la1) * cos(la2) * sin((lo2 - lo1) / 2) ** 2
    return 2 * 6371000 * asin(sqrt(h))


def trim_privacy(track: list[list[float]], home_bases: list[dict], radius_m: float) -> list[list[float]]:
    homes = [[h["lat"], h["lon"]] for h in home_bases if "lat" in h and "lon" in h]
    if not homes or radius_m <= 0 or not track:
        return track

    def near(p):
        return any(haversine_m(p, h) < radius_m for h in homes)

    start, end = 0, len(track)
    while start < end and near(track[start]):
        start += 1
    while end > start and near(track[end - 1]):
        end -= 1
    return track[start:end]


def build_bundle(store, today: date, privacy_m: float = 0) -> dict:
    settings = {k: v for k, v in store.settings().items() if not k.startswith("secret")}
    activities = store.activities()
    plan = store.plan()
    match = match_sessions(plan, activities, today)
    homes = settings.get("home_bases", [])

    acts = []
    for a in activities:
        d = a.to_dict()
        if privacy_m:
            d["polyline"] = trim_privacy(d["polyline"], homes, privacy_m)
        acts.append(d)

    current = iso_week(today)
    weeks = [current]
    for _ in range(15):
        weeks.insert(0, previous_week(weeks[0]))
    for _ in range(4):
        weeks.append(next_week(weeks[-1]))

    return {
        "generated": datetime.now().isoformat(timespec="seconds"),
        "today": today.isoformat(),
        "settings": settings,
        "activities": acts,
        "plan": plan.to_dict(),
        "races": [r.to_dict() for r in store.races()],
        "proposals": {w: [p.to_dict() for p in ps] for w, ps in store.all_proposals().items()},
        "reviews": store.reviews(),
        "notes": store.notes(),
        "garmin_pushed": store.garmin_pushed(),
        "metrics": {
            "fitness": fitness_series(activities, settings, today, days=180),
            "weeks": [week_compliance(plan, activities, w, match) for w in weeks],
            "sessions": match["sessions"],
            "extras": match["extras"],
            "on_track": on_track(plan, activities, settings, today),
        },
    }

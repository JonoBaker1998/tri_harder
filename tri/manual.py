"""Activities entered by hand (e.g. a swim without the watch)."""
from __future__ import annotations

import re
import uuid
from datetime import datetime

from .model import SPORTS, Activity

_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_TIME = re.compile(r"^\d{2}:\d{2}$")


def _num(d: dict, key: str, lo: float, hi: float, required: bool = False) -> float | None:
    v = d.get(key)
    if v in (None, ""):
        if required:
            raise ValueError(f"{key} is required")
        return None
    try:
        v = float(v)
    except (TypeError, ValueError):
        raise ValueError(f"{key} must be a number") from None
    if not lo < v <= hi:
        raise ValueError(f"{key} must be between {lo} and {hi}")
    return v


def manual_activity(d: dict) -> Activity:
    """Build an Activity from form fields: sport, date, time?, duration_min, swim_min?, distance_km?, avg_hr?, name?"""
    sport = d.get("sport")
    if sport not in SPORTS:
        raise ValueError(f"sport must be one of {', '.join(SPORTS)}")
    day, time = str(d.get("date") or ""), str(d.get("time") or "12:00")
    if not _DATE.match(day) or not _TIME.match(time):
        raise ValueError("date must be YYYY-MM-DD and time HH:MM")
    try:
        start = datetime.fromisoformat(f"{day}T{time}:00").astimezone()  # local timezone for that date
    except ValueError:
        raise ValueError("not a real date/time") from None
    duration = _num(d, "duration_min", 0, 24 * 60, required=True) * 60
    swim = _num(d, "swim_min", 0, 24 * 60) if sport == "swim" else None
    if swim is not None and swim * 60 > duration:
        raise ValueError("swim time can't be longer than total pool time")
    km = _num(d, "distance_km", -1, 1000)
    if km is not None and km < 0:
        raise ValueError("distance_km can't be negative")
    hr = _num(d, "avg_hr", 30, 230)
    moving = swim * 60 if swim else None
    meters = km * 1000 if km else None
    name = str(d.get("name") or "").strip()[:120] or f"{sport.capitalize()} (added manually)"
    return Activity(
        id=f"manual-{day.replace('-', '')}-{uuid.uuid4().hex[:8]}",
        source="manual", sport=sport, name=name, start=start.isoformat(),
        duration_s=duration, moving_s=moving, distance_m=meters, avg_hr=hr,
        avg_speed_mps=meters / (moving or duration) if meters else None,
    )

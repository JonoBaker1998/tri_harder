"""ISO week helpers. Week ids look like '2026-W48'."""
from datetime import date, timedelta


def iso_week(d: date) -> str:
    y, w, _ = d.isocalendar()
    return f"{y}-W{w:02d}"


def week_bounds(week: str) -> tuple[date, date]:
    y, w = week.split("-W")
    monday = date.fromisocalendar(int(y), int(w), 1)
    return monday, monday + timedelta(days=6)


def next_week(week: str) -> str:
    return iso_week(week_bounds(week)[0] + timedelta(days=7))


def previous_week(week: str) -> str:
    return iso_week(week_bounds(week)[0] - timedelta(days=7))

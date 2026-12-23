"""Send things *to* Garmin Connect: planned sessions as structured workouts, and routes as courses.

Workouts use garminconnect's supported workout API. Courses use the same (undocumented) endpoints as
the Garmin Connect website's GPX import, so they may need fixing if Garmin changes them.
"""
from __future__ import annotations

import re
from xml.sax.saxutils import escape

from .model import Session
from .store import Store

# --- workouts ----------------------------------------------------------------

_SPORT = {
    "run": {"sportTypeId": 1, "sportTypeKey": "running", "displayOrder": 1},
    "bike": {"sportTypeId": 2, "sportTypeKey": "cycling", "displayOrder": 2},
    "swim": {"sportTypeId": 4, "sportTypeKey": "swimming", "displayOrder": 3},
}
_STEP = {
    "warmup": {"stepTypeId": 1, "stepTypeKey": "warmup", "displayOrder": 1},
    "cooldown": {"stepTypeId": 2, "stepTypeKey": "cooldown", "displayOrder": 2},
    "interval": {"stepTypeId": 3, "stepTypeKey": "interval", "displayOrder": 3},
}
_TIME = {"conditionTypeId": 2, "conditionTypeKey": "time", "displayOrder": 2, "displayable": True}
_DISTANCE = {"conditionTypeId": 3, "conditionTypeKey": "distance", "displayOrder": 3, "displayable": True}
_NO_TARGET = {"workoutTargetTypeId": 1, "workoutTargetTypeKey": "no.target", "displayOrder": 1}
_HR_TARGET = {"workoutTargetTypeId": 4, "workoutTargetTypeKey": "heart.rate.zone", "displayOrder": 4}
_HARD_TYPES = {"tempo", "intervals", "brick"}


def hr_range(s: Session, settings: dict) -> tuple[int, int]:
    """Easy-session heart-rate band: the plan's 'heart rate under N' if written, else Zone 2 (60–70% of reserve)."""
    m = re.search(r"heart rate under (\d{2,3})", s.description, re.I)
    if m:
        cap = int(m.group(1))
        return cap - 14, cap
    mx, rest = settings.get("max_hr") or 190, settings.get("rest_hr") or 60
    return round(rest + 0.6 * (mx - rest)), round(rest + 0.7 * (mx - rest))


def _step(order: int, kind: str, seconds: float, target: tuple[int, int] | None = None) -> dict:
    step = {"type": "ExecutableStepDTO", "stepOrder": order, "stepType": _STEP[kind], "endCondition": _TIME,
            "endConditionValue": seconds, "targetType": _HR_TARGET if target else _NO_TARGET}
    if target:
        step["targetValueOne"], step["targetValueTwo"] = target
    return step


def session_workout(s: Session, settings: dict) -> dict | None:
    """A Garmin workout for a planned run, ride or swim. Strength and rest days aren't sent."""
    if s.sport not in _SPORT or s.type == "rest" or s.duration_min <= 0:
        return None
    total = s.duration_min * 60
    if s.sport == "swim":
        metres = round((s.distance_km or 0) * 1000) or None
        step = {"type": "ExecutableStepDTO", "stepOrder": 1, "stepType": _STEP["interval"],
                "endCondition": _DISTANCE if metres else _TIME, "endConditionValue": metres or total,
                "targetType": _NO_TARGET}
        steps, extra = [step], {"poolLength": 25.0, "poolLengthUnit": {"unitId": 1, "unitKey": "meter", "factor": 100.0}}
    else:
        easy = s.intensity <= 2 and s.type not in _HARD_TYPES
        target = hr_range(s, settings) if easy else None
        if s.duration_min >= 30:
            steps = [_step(1, "warmup", 600), _step(2, "interval", total - 900, target), _step(3, "cooldown", 300)]
        else:
            steps = [_step(1, "interval", total, target)]
        extra = {}
    return {
        "workoutName": s.title[:80],
        "description": s.description[:1000],
        "sportType": _SPORT[s.sport],
        "estimatedDurationInSecs": total,
        "workoutSegments": [{"segmentOrder": 1, "sportType": _SPORT[s.sport], "workoutSteps": steps}],
        **extra,
    }


def push_workout(client, store: Store, s: Session, settings: dict) -> dict:
    """Upload the session as a workout and put it on its day in the Garmin calendar. Re-sending replaces it."""
    w = session_workout(s, settings)
    if w is None:
        raise ValueError(f"{s.title} can't be sent to Garmin (only runs, rides and swims can).")
    pushed = store.garmin_pushed()
    old = pushed.get(s.id)
    if old:
        try:
            client.delete_workout(old["workout_id"])
        except Exception:  # already deleted in Garmin Connect: fine
            pass
    wid = client.upload_workout(w)["workoutId"]
    sched = client.schedule_workout(wid, s.date) or {}
    sid = sched.get("workoutScheduleId") or (sched.get("workoutScheduleDTO") or {}).get("workoutScheduleId")
    result = {"workout_id": wid, "schedule_id": sid, "url": f"https://connect.garmin.com/modern/workout/{wid}"}
    pushed[s.id] = result
    store.save_garmin_pushed(pushed)
    return result


# --- courses -----------------------------------------------------------------

_COURSE_TYPE = {"run": 1, "road": 10, "gravel": 143}


def course_activity_type(sport: str) -> int:
    return _COURSE_TYPE.get(sport, 1)


def gpx_from_coords(name: str, coords: list[list[float]]) -> str:
    pts = "".join(
        f'<trkpt lat="{c[0]}" lon="{c[1]}">' + (f"<ele>{c[2]}</ele>" if len(c) > 2 and c[2] is not None else "") + "</trkpt>"
        for c in coords
    )
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="tri_harder" '
            f'xmlns="http://www.topografix.com/GPX/1/1"><trk><name>{escape(name)}</name><trkseg>{pts}</trkseg></trk></gpx>')


def push_course(client, name: str, coords: list[list[float]], sport: str) -> dict:
    """Create a Garmin Connect course from a route, the way the website's GPX import does."""
    if len(coords) < 2:
        raise ValueError("The route has no points.")
    gpx = gpx_from_coords(name, coords).encode("utf-8")
    course = client.client.post("connectapi", "/course-service/course/import",
                                files={"file": ("route.gpx", gpx)}, api=True)
    pts = course.get("geoPoints") or []
    if not pts:
        raise ValueError("Garmin couldn't read the route.")
    course.update(courseName=name[:80], activityTypePk=course_activity_type(sport), rulePK=2, sourceTypeId=3,
                  coordinateSystem="WGS84", targetCoordinateSystem="WGS84", originalCoordinateSystem="WGS84",
                  startPoint=pts[0], distanceMeter=pts[-1].get("distance"))
    saved = client.client.post("connectapi", "/course-service/course", json=course, api=True)
    cid = saved["courseId"]
    return {"course_id": cid, "url": f"https://connect.garmin.com/modern/course/{cid}"}

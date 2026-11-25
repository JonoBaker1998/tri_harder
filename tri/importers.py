"""Import activity files exported from Garmin Connect (.gpx, .fit)."""
from __future__ import annotations

import hashlib
from datetime import timezone
from pathlib import Path

from .model import Activity

_TYPE_MAP = {
    "run": "run", "running": "run", "trail_running": "run", "treadmill_running": "run",
    "cycling": "bike", "biking": "bike", "road_biking": "bike", "ride": "bike", "virtual_ride": "bike",
    "swimming": "swim", "lap_swimming": "swim", "open_water_swimming": "swim",
    "training": "strength", "strength_training": "strength",
}


def map_sport(raw: str | None, default: str = "run") -> str:
    if not raw:
        return default
    return _TYPE_MAP.get(raw.strip().lower(), "other")


def simplify(points: list, max_points: int = 500) -> list:
    """Even-stride thinning that always keeps the first and last point."""
    if len(points) <= max_points:
        return list(points)
    step = (len(points) - 1) / (max_points - 1)
    return [points[round(i * step)] for i in range(max_points)]


def import_file(path: Path) -> Activity:
    path = Path(path)
    raw = path.read_bytes()
    aid = "file-" + hashlib.sha1(raw).hexdigest()[:12]
    ext = path.suffix.lower()
    if ext == ".gpx":
        return _import_gpx(aid, raw.decode("utf-8"))
    if ext == ".fit":
        return _import_fit(aid, path)
    raise ValueError(f"Unsupported file type: {ext} (use .gpx or .fit)")


def _iso(dt) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone().isoformat(timespec="seconds")


def _import_gpx(aid: str, text: str) -> Activity:
    import gpxpy

    gpx = gpxpy.parse(text)
    pts = [p for t in gpx.tracks for s in t.segments for p in s.points]
    if len(pts) < 2:
        raise ValueError("GPX file has fewer than 2 track points")
    track = gpx.tracks[0]
    hrs = []
    for p in pts:
        for ext in p.extensions:
            for el in ext.iter():
                if el.tag.endswith("hr") and el.text:
                    hrs.append(float(el.text))
    duration = (pts[-1].time - pts[0].time).total_seconds() if pts[0].time and pts[-1].time else 0.0
    up, _down = gpx.get_uphill_downhill()
    dist = gpx.length_3d() or gpx.length_2d()
    return Activity(
        id=aid, source="file", sport=map_sport(track.type), name=track.name or "Imported activity",
        start=_iso(pts[0].time), duration_s=duration, distance_m=dist, elevation_gain_m=up,
        avg_hr=sum(hrs) / len(hrs) if hrs else None, max_hr=max(hrs) if hrs else None,
        avg_speed_mps=dist / duration if duration else None,
        polyline=simplify([[round(p.latitude, 6), round(p.longitude, 6)] for p in pts]),
    )


def _import_fit(aid: str, path: Path) -> Activity:
    import fitdecode

    SEMI = 180 / 2**31
    pts, hrs, session = [], [], {}
    with fitdecode.FitReader(str(path)) as fit:
        for frame in fit:
            if not isinstance(frame, fitdecode.FitDataMessage):
                continue
            if frame.name == "record":
                lat, lon = frame.get_value("position_lat", fallback=None), frame.get_value("position_long", fallback=None)
                if lat is not None and lon is not None:
                    pts.append([round(lat * SEMI, 6), round(lon * SEMI, 6)])
            elif frame.name == "session":
                session = {f.name: f.value for f in frame.fields}
    start = session.get("start_time")
    if start is None:
        raise ValueError("FIT file has no session message")
    duration = float(session.get("total_elapsed_time") or 0)
    dist = session.get("total_distance")
    return Activity(
        id=aid, source="file", sport=map_sport(str(session.get("sport", "")), "other"),
        name=f"Imported {session.get('sport', 'activity')}", start=_iso(start), duration_s=duration,
        moving_s=session.get("total_timer_time"), distance_m=dist,
        elevation_gain_m=session.get("total_ascent"), avg_hr=session.get("avg_heart_rate"),
        max_hr=session.get("max_heart_rate"), avg_speed_mps=session.get("enhanced_avg_speed") or session.get("avg_speed"),
        avg_power_w=session.get("avg_power"), polyline=simplify(pts),
    )

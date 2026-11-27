"""Garmin Connect sync via the unofficial `garminconnect` library.

Garmin has no public API for individuals, so this logs in as you. Tokens are cached in
~/.garminconnect after the first login. If Garmin changes its login and this breaks, export
.fit/.gpx files from Garmin Connect and use `python -m tri import` instead.
"""
from __future__ import annotations

import getpass
import os
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from .importers import simplify
from .model import Activity
from .store import Store

TOKEN_DIR = Path("~/.garminconnect").expanduser()


def map_type(key: str | None) -> str:
    k = (key or "").lower()
    if "running" in k:
        return "run"
    if any(x in k for x in ("cycling", "biking", "ride")):
        return "bike"
    if "swim" in k:
        return "swim"
    if "strength" in k:
        return "strength"
    return "other"


def _start_iso(s: dict) -> str:
    local = datetime.fromisoformat(s["startTimeLocal"].replace(" ", "T"))
    gmt = s.get("startTimeGMT")
    if gmt:
        offset = local - datetime.fromisoformat(gmt.replace(" ", "T"))
        tz = timezone(timedelta(minutes=round(offset.total_seconds() / 60)))
        return local.replace(tzinfo=tz).isoformat(timespec="seconds")
    return local.isoformat(timespec="seconds")


def to_activity(s: dict, polyline: list[list[float]]) -> Activity:
    return Activity(
        id=f"garmin-{s['activityId']}", source="garmin", sport=map_type((s.get("activityType") or {}).get("typeKey")),
        name=s.get("activityName") or "Activity", start=_start_iso(s), duration_s=float(s.get("duration") or 0),
        moving_s=s.get("movingDuration"), distance_m=s.get("distance"), elevation_gain_m=s.get("elevationGain"),
        avg_hr=s.get("averageHR"), max_hr=s.get("maxHR"), avg_speed_mps=s.get("averageSpeed"),
        avg_power_w=s.get("avgPower"), polyline=polyline,
    )


def _polyline(details: dict) -> list[list[float]]:
    pts = ((details or {}).get("geoPolylineDTO") or {}).get("polyline") or []
    return simplify([[round(p["lat"], 6), round(p["lon"], 6)] for p in pts if p.get("lat") is not None])


def _read_env(path: Path = Path(".env")) -> dict[str, str]:
    env = {}
    if path.exists():
        for line in path.read_text().splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def login():
    """Return a logged-in garminconnect.Garmin client (tokens → .env → prompt)."""
    import garminconnect

    if TOKEN_DIR.exists():
        try:
            g = garminconnect.Garmin()
            g.login(str(TOKEN_DIR))
            return g
        except Exception:
            pass  # fall through to a fresh login
    env = {**_read_env(), **os.environ}
    email = env.get("GARMIN_EMAIL") or input("Garmin email: ")
    password = env.get("GARMIN_PASSWORD") or getpass.getpass("Garmin password: ")
    g = garminconnect.Garmin(email, password, prompt_mfa=lambda: input("Garmin MFA code: "))
    g.login()
    TOKEN_DIR.mkdir(parents=True, exist_ok=True)
    dump = getattr(getattr(g, "client", None), "dump", None) or getattr(getattr(g, "garth", None), "dump", None)
    if dump:
        dump(str(TOKEN_DIR))
    return g


def heart_rates(client, today: date) -> dict:
    """Resting HR (7-day average), max HR and lactate threshold HR from Garmin Connect. Missing values are left out."""
    out: dict = {}
    for day in (today, today - timedelta(days=1)):  # today's value may not exist yet early in the morning
        try:
            hr = client.get_heart_rates(day.isoformat()) or {}
        except Exception:
            break
        rest = hr.get("lastSevenDaysAvgRestingHeartRate") or hr.get("restingHeartRate")
        if rest:
            out["rest_hr"] = int(rest)
            break
    try:
        zones = client.connectapi("/biometric-service/heartRateZones") or []
    except Exception:
        zones = []
    zone = next((z for z in zones if z.get("sport") == "DEFAULT"), zones[0] if zones else {})
    if zone.get("maxHeartRateUsed"):
        out["max_hr"] = int(zone["maxHeartRateUsed"])
    if zone.get("lactateThresholdHeartRateUsed"):
        out["lthr"] = int(zone["lactateThresholdHeartRateUsed"])
    return out


def sync(store: Store, since: date, client=None, today: date | None = None) -> int:
    client = client or login()
    today = today or date.today()
    written = 0
    for s in client.get_activities_by_date(since.isoformat(), today.isoformat()):
        try:
            details = client.get_activity_details(str(s["activityId"]))
        except Exception:
            details = {}
        store.save_activity(to_activity(s, _polyline(details)))
        written += 1
    settings = store.settings()
    hr = heart_rates(client, today)
    if hr:
        settings.update(hr)
        labels = {"rest_hr": "Garmin 7-day resting average", "max_hr": "Garmin heart-rate zone setting",
                  "lthr": "Garmin lactate threshold"}
        settings["hr_source"] = {k: f"{labels[k]}, {today.isoformat()}" for k in hr}
    settings["last_sync"] = datetime.now().isoformat(timespec="seconds")
    store.save_settings(settings)
    return written

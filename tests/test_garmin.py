import json
from datetime import date
from pathlib import Path

import pytest

from tri.garmin import map_type, sync, to_activity
from tri.store import Store

FIX = Path(__file__).parent / "fixtures"


def summary():
    return json.loads((FIX / "garmin_activity.json").read_text())


def test_to_activity_maps_fields():
    a = to_activity(summary(), [[52.37, 4.89], [52.38, 4.90]])
    assert a.id == "garmin-17123456789"
    assert a.source == "garmin"
    assert a.sport == "run"
    assert a.name == "Amsterdam Running"
    assert a.start == "2026-11-24T07:12:05+01:00"
    assert a.duration_s == 2712.5
    assert a.distance_m == 8034.2
    assert a.avg_hr == 148.0
    assert a.polyline == [[52.37, 4.89], [52.38, 4.90]]


@pytest.mark.parametrize("key,sport", [
    ("running", "run"), ("trail_running", "run"), ("treadmill_running", "run"),
    ("road_biking", "bike"), ("virtual_ride", "bike"), ("indoor_cycling", "bike"), ("gravel_cycling", "bike"),
    ("lap_swimming", "swim"), ("open_water_swimming", "swim"),
    ("strength_training", "strength"), ("yoga", "other"),
])
def test_type_mapping(key, sport):
    assert map_type(key) == sport


class FakeClient:
    def __init__(self):
        self.calls = 0

    def get_activities_by_date(self, start, end):
        self.calls += 1
        return [summary()]

    def get_activity_details(self, activity_id, maxchart=2000, maxpoly=4000):
        return {"geoPolylineDTO": {"polyline": [{"lat": 52.37, "lon": 4.89}, {"lat": 52.38, "lon": 4.90}]}}


def test_sync_idempotent(tmp_path):
    st = Store(tmp_path)
    fake = FakeClient()
    assert sync(st, date(2026, 11, 1), client=fake, today=date(2026, 11, 25)) == 1
    assert sync(st, date(2026, 11, 1), client=fake, today=date(2026, 11, 25)) == 1
    assert len(list((tmp_path / "activities").glob("*.json"))) == 1
    assert st.activities()[0].polyline == [[52.37, 4.89], [52.38, 4.90]]
    assert st.settings()["last_sync"].startswith("20")


def test_sync_without_gps(tmp_path):
    class NoGps(FakeClient):
        def get_activity_details(self, *a, **k):
            return {}
    assert sync(Store(tmp_path), date(2026, 11, 1), client=NoGps(), today=date(2026, 11, 25)) == 1
    assert Store(tmp_path).activities()[0].polyline == []


class HrClient(FakeClient):
    def get_heart_rates(self, cdate):
        return {"calendarDate": cdate, "restingHeartRate": 49, "lastSevenDaysAvgRestingHeartRate": 48}

    def connectapi(self, path, **kw):
        assert path == "/biometric-service/heartRateZones"
        return [{"sport": "RUNNING", "maxHeartRateUsed": 195, "lactateThresholdHeartRateUsed": None},
                {"sport": "DEFAULT", "maxHeartRateUsed": 192, "lactateThresholdHeartRateUsed": 171}]


def test_sync_updates_heart_rates_from_garmin(tmp_path):
    st = Store(tmp_path)
    st.save_settings({"max_hr": 190, "rest_hr": 51, "weekly_hours": "6-8"})
    sync(st, date(2026, 11, 1), client=HrClient(), today=date(2026, 11, 27))
    s = st.settings()
    assert s["rest_hr"] == 48          # 7-day average, steadier than one night
    assert s["max_hr"] == 192          # Garmin's DEFAULT zone setting
    assert s["lthr"] == 171
    assert s["weekly_hours"] == "6-8"  # other settings kept
    assert s["hr_source"]["rest_hr"].startswith("Garmin")


def test_sync_keeps_heart_rates_when_garmin_has_none(tmp_path):
    st = Store(tmp_path)
    st.save_settings({"max_hr": 190, "rest_hr": 51})
    sync(st, date(2026, 11, 1), client=FakeClient(), today=date(2026, 11, 27))  # no HR endpoints at all
    s = st.settings()
    assert (s["max_hr"], s["rest_hr"]) == (190, 51)
    assert "lthr" not in s

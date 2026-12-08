import pytest

from tri.manual import manual_activity


def test_manual_swim_with_pool_and_swim_time():
    a = manual_activity({"sport": "swim", "date": "2026-11-30", "time": "20:00", "duration_min": 45,
                         "swim_min": 30, "distance_km": 1.8, "name": "Forgot my watch"})
    assert a.source == "manual" and a.id.startswith("manual-")
    assert a.sport == "swim" and a.date == "2026-11-30" and a.start.startswith("2026-11-30T20:00:00")
    assert a.duration_s == 45 * 60 and a.moving_s == 30 * 60 and a.active_s == 30 * 60
    assert a.distance_m == 1800
    assert a.avg_speed_mps == pytest.approx(1800 / 1800)  # pace from swim time, not pool time
    assert a.name == "Forgot my watch"


def test_manual_run_defaults():
    a = manual_activity({"sport": "run", "date": "2026-12-08", "duration_min": 35, "avg_hr": 140})
    assert a.start.startswith("2026-12-08T12:00:00") and a.avg_hr == 140
    assert a.moving_s is None and a.distance_m is None and a.avg_speed_mps is None
    assert a.name == "Run (added manually)"


def test_manual_ids_are_unique():
    d = {"sport": "run", "date": "2026-12-08", "duration_min": 35}
    assert manual_activity(d).id != manual_activity(d).id


@pytest.mark.parametrize("bad", [
    {"sport": "yoga", "date": "2026-12-08", "duration_min": 30},
    {"sport": "run", "date": "08/12/2026", "duration_min": 30},
    {"sport": "run", "date": "2026-12-08", "duration_min": 0},
    {"sport": "run", "date": "2026-12-08"},
    {"sport": "swim", "date": "2026-12-08", "duration_min": 30, "swim_min": 40},
    {"sport": "run", "date": "2026-12-08", "duration_min": 30, "avg_hr": 400},
    {"sport": "run", "date": "2026-12-08", "time": "25:00", "duration_min": 30},
    {"sport": "run", "date": "2026-12-08", "duration_min": 30, "distance_km": -1},
])
def test_manual_rejects_bad_input(bad):
    with pytest.raises(ValueError):
        manual_activity(bad)

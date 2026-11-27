from datetime import date
from math import exp

import pytest

from tri.metrics import activity_load, fitness_series, match_sessions, on_track, week_compliance, week_summary
from tri.model import Activity, Plan, Session
from tri.store import Store


def act(id, sport, day, minutes, hr=None, source="garmin"):
    return Activity(id=id, source=source, sport=sport, name=id, start=f"{day}T07:00:00+00:00",
                    duration_s=minutes * 60, avg_hr=hr)


def sess(id, sport, day, minutes):
    return Session(id, day, sport, "easy", id, minutes)


def test_load_fallback_without_hr():
    assert activity_load(act("a", "swim", "2026-11-20", 60), {}) == pytest.approx(54.0)


def test_load_trimp():
    s = {"max_hr": 190, "rest_hr": 50}
    r = 100 / 140
    assert activity_load(act("a", "run", "2026-11-20", 60, hr=150), s) == pytest.approx(60 * r * 0.64 * exp(1.92 * r), rel=1e-6)


def test_load_hr_without_settings_falls_back():
    assert activity_load(act("a", "run", "2026-11-20", 60, hr=150), {}) == pytest.approx(60.0)


def test_matching():
    plan = Plan(None, [], [
        sess("run-tue", "run", "2026-11-24", 45),
        sess("bike-wed", "bike", "2026-11-25", 60),
        sess("swim-mon", "swim", "2026-11-23", 40),
        sess("run-sun", "run", "2026-11-29", 90),
    ])
    acts = [
        act("a-run", "run", "2026-11-24", 40),
        act("a-bike", "bike", "2026-11-26", 30),
        act("a-str", "strength", "2026-11-24", 30),
    ]
    m = match_sessions(plan, acts, date(2026, 11, 27))
    assert m["sessions"]["run-tue"] == {"status": "done", "activity_id": "a-run"}
    assert m["sessions"]["bike-wed"] == {"status": "partial", "activity_id": "a-bike"}
    assert m["sessions"]["swim-mon"] == {"status": "missed", "activity_id": None}
    assert m["sessions"]["run-sun"] == {"status": "upcoming", "activity_id": None}
    assert m["extras"] == ["a-str"]


def test_week_compliance_caps_overdone_sessions():
    plan = Plan(None, [], [sess("r", "run", "2026-11-24", 60), sess("b", "bike", "2026-11-25", 60)])
    acts = [act("a", "run", "2026-11-24", 120)]
    wc = week_compliance(plan, acts, "2026-W48")
    assert wc["by_sport"]["run"] == {"planned_min": 60, "actual_min": 120}
    assert wc["compliance"] == pytest.approx(0.5)
    assert week_compliance(plan, acts, "2026-W50")["compliance"] is None


def test_on_track_unknown_when_empty():
    assert on_track(Plan(), [], {}, date(2026, 11, 25))["status"] == "unknown"


def test_on_track_green():
    plan = Plan(None, [], [sess("a", "run", "2026-11-10", 30), sess("b", "run", "2026-11-17", 30)])
    acts = [act("x", "run", "2026-11-10", 30), act("y", "run", "2026-11-17", 30)]
    assert on_track(plan, acts, {}, date(2026, 11, 25))["status"] == "green"


def test_on_track_amber_overreaching():
    # Two completed weeks fully done, but a huge recent block drives TSB below -30.
    plan = Plan(None, [], [sess("a", "run", "2026-11-10", 30), sess("b", "run", "2026-11-17", 30)])
    acts = [act("x", "run", "2026-11-10", 30), act("y", "run", "2026-11-17", 30)]
    acts += [act(f"big{d}", "bike", f"2026-11-{d}", 300) for d in range(18, 25)]
    r = on_track(plan, acts, {}, date(2026, 11, 25))
    assert r["tsb"] < -30
    assert r["status"] == "amber"
    assert "overreaching" in r["reasons"]


def test_on_track_red():
    plan = Plan(None, [], [sess("a", "run", "2026-11-10", 60), sess("b", "run", "2026-11-17", 60)])
    assert on_track(plan, [], {}, date(2026, 11, 25))["status"] == "red"


def test_fitness_series_length_and_order():
    s = fitness_series([act("a", "run", "2026-11-20", 60)], {}, date(2026, 11, 25), days=10)
    assert len(s) == 10
    assert s[-1]["date"] == "2026-11-25"
    assert s[0]["ctl"] <= s[-1]["ctl"]


def test_summary_excludes_strava(tmp_path):
    st = Store(tmp_path)
    st.save_activity(act("garmin-1", "run", "2026-11-24", 40))
    st.save_activity(act("strava-1", "run", "2026-11-25", 40, source="strava"))
    out = week_summary(st, "2026-W48", date(2026, 11, 30))
    ids = [a["id"] for a in out["activities"]]
    assert ids == ["garmin-1"]
    assert "polyline" not in out["activities"][0]


def test_swim_load_counts_only_swimming_time():
    a = act("s", "swim", "2026-11-20", 75)
    a.moving_s = 30 * 60  # 30 min swimming in a 75 min pool visit
    assert activity_load(a, {}) == pytest.approx(30 * 0.9)


def test_swim_without_moving_time_uses_duration():
    assert activity_load(act("s", "swim", "2026-11-20", 40), {}) == pytest.approx(40 * 0.9)


def test_non_swim_keeps_elapsed_time():
    a = act("b", "bike", "2026-11-20", 60)
    a.moving_s = 45 * 60  # coffee stop still counts for rides
    assert activity_load(a, {}) == pytest.approx(60 * 0.8)


def test_swim_compliance_uses_swimming_time():
    a = act("s", "swim", "2026-11-23", 75)
    a.moving_s = 30 * 60
    plan = Plan(sessions=[sess("p", "swim", "2026-11-23", 45)])
    status = match_sessions(plan, [a], date(2026, 11, 29))
    assert status["sessions"]["p"]["status"] == "partial"
    assert week_compliance(plan, [a], "2026-W48")["by_sport"]["swim"]["actual_min"] == 30

from tri.model import Activity, Phase, Plan, Proposal, Race, Session
from tri.store import Store


def _activity():
    return Activity(
        id="file-abc", source="file", sport="run", name="Run",
        start="2026-11-20T07:00:00+00:00", duration_s=1800.0, moving_s=1750.0,
        distance_m=5000.0, elevation_gain_m=20.0, avg_hr=150.0, max_hr=170.0,
        avg_speed_mps=2.8, avg_power_w=None, laps=[{"duration_s": 900}],
        polyline=[[51.5, -0.12], [51.51, -0.12]],
    )


def test_store_roundtrip(tmp_path):
    s = Store(tmp_path)
    a = _activity()
    s.save_activity(a)
    assert [x.to_dict() for x in s.activities()] == [a.to_dict()]

    plan = Plan(
        goal_race_id="r1",
        phases=[Phase("Base", "2026-11-23", "2027-01-31", "aerobic")],
        sessions=[Session("s1", "2026-11-24", "run", "easy", "Easy run", 45, 8.0, 2, "Z2")],
    )
    s.save_plan(plan)
    assert s.plan().to_dict() == plan.to_dict()

    race = Race("r1", "IRONMAN 70.3 Costa Navarino", "2027-10-24", "Greece", "70.3", "A", "", "", False)
    s.save_races([race])
    assert [r.to_dict() for r in s.races()] == [race.to_dict()]

    p = Proposal("p1", "2026-11-29T20:00:00", "remove", "s1", {}, "tired", "pending", None)
    s.save_proposals("2026-W49", [p])
    assert [x.to_dict() for x in s.proposals("2026-W49")] == [p.to_dict()]
    assert list(s.all_proposals()) == ["2026-W49"]


def test_empty_store(tmp_path):
    s = Store(tmp_path)
    assert s.plan().to_dict() == Plan(None, [], []).to_dict()
    assert s.activities() == []
    assert s.races() == []
    assert s.settings() == {}
    assert s.reviews() == {}
    assert s.notes() == {}

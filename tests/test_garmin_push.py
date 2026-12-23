from tri.garmin_push import (
    course_activity_type, gpx_from_coords, hr_range, push_course, push_workout, session_workout,
)
from tri.model import Session
from tri.store import Store

SETTINGS = {"max_hr": 192, "rest_hr": 51}


def ses(**kw):
    base = dict(id="2026-W52-run-sun", date="2026-12-27", sport="run", type="long", title="Long aerobic run",
                duration_min=45, distance_km=7.0, intensity=2,
                description="45' easy, about 7 km. Heart rate under 148; walk 1' every 15' if it creeps up.")
    base.update(kw)
    return Session(**base)


def steps(w):
    return w["workoutSegments"][0]["workoutSteps"]


def test_hr_range_uses_the_plan_cap_when_written():
    assert hr_range(ses(), SETTINGS) == (134, 148)


def test_hr_range_falls_back_to_zone_2_from_heart_rate_reserve():
    assert hr_range(ses(description="Easy spin."), SETTINGS) == (136, 150)


def test_easy_run_has_warmup_main_with_hr_target_and_cooldown():
    w = session_workout(ses(), SETTINGS)
    assert w["sportType"]["sportTypeKey"] == "running"
    assert w["workoutName"] == "Long aerobic run"
    assert w["estimatedDurationInSecs"] == 45 * 60
    kinds = [s["stepType"]["stepTypeKey"] for s in steps(w)]
    assert kinds == ["warmup", "interval", "cooldown"]
    assert sum(s["endConditionValue"] for s in steps(w)) == 45 * 60
    main = steps(w)[1]
    assert main["targetType"]["workoutTargetTypeKey"] == "heart.rate.zone"
    assert (main["targetValueOne"], main["targetValueTwo"]) == (134, 148)
    assert "Heart rate under 148" in w["description"]


def test_hard_bike_session_has_no_hr_cap_on_the_main_set():
    w = session_workout(ses(sport="bike", type="intervals", intensity=4, title="Bike intervals",
                            description="4×8' at threshold"), SETTINGS)
    assert w["sportType"]["sportTypeKey"] == "cycling"
    assert steps(w)[1]["targetType"]["workoutTargetTypeKey"] == "no.target"


def test_swim_is_one_distance_step_in_a_25m_pool():
    w = session_workout(ses(sport="swim", type="endurance", title="Aerobic swim", duration_min=29, distance_km=1.8,
                            description="300 easy. 3×400 aerobic."), SETTINGS)
    assert w["sportType"]["sportTypeKey"] == "swimming"
    assert w["poolLength"] == 25.0
    (only,) = steps(w)
    assert only["endCondition"]["conditionTypeKey"] == "distance"
    assert only["endConditionValue"] == 1800


def test_strength_and_rest_are_not_sent():
    assert session_workout(ses(sport="strength", type="strength"), SETTINGS) is None
    assert session_workout(ses(sport="other", type="rest", duration_min=0), SETTINGS) is None


class FakeGarmin:
    def __init__(self):
        self.calls = []

    def upload_workout(self, w):
        self.calls.append(("upload", w["workoutName"]))
        return {"workoutId": 111}

    def schedule_workout(self, wid, d):
        self.calls.append(("schedule", wid, d))
        return {"workoutScheduleId": 222}

    def delete_workout(self, wid):
        self.calls.append(("delete", wid))

    class client:  # noqa: N801 - mimics garminconnect's .client
        posts = []

        @classmethod
        def post(cls, _svc, path, **kw):
            cls.posts.append(path)
            if path.endswith("/import"):
                return {"geoPoints": [{"latitude": 1, "longitude": 2, "distance": 0.0},
                                      {"latitude": 1.01, "longitude": 2, "distance": 1112.0}], "courseLines": []}
            return {"courseId": 999, **kw["json"]}


def test_push_workout_uploads_schedules_and_remembers(tmp_path):
    store, g = Store(tmp_path), FakeGarmin()
    r = push_workout(g, store, ses(), SETTINGS)
    assert r == {"workout_id": 111, "schedule_id": 222, "url": "https://connect.garmin.com/modern/workout/111"}
    assert g.calls == [("upload", "Long aerobic run"), ("schedule", 111, "2026-12-27")]
    assert store.garmin_pushed()["2026-W52-run-sun"]["workout_id"] == 111


def test_pushing_again_replaces_the_old_workout(tmp_path):
    store, g = Store(tmp_path), FakeGarmin()
    push_workout(g, store, ses(), SETTINGS)
    push_workout(g, store, ses(), SETTINGS)
    assert ("delete", 111) in g.calls


def test_push_course_imports_then_saves_with_start_point_and_type():
    g = FakeGarmin()
    r = push_course(g, "Loop 1 10km", [[1, 2, 5], [1.01, 2, 6]], "road")
    assert g.client.posts[-2:] == ["/course-service/course/import", "/course-service/course"]
    assert r == {"course_id": 999, "url": "https://connect.garmin.com/modern/course/999"}


def test_course_types_and_gpx():
    assert course_activity_type("run") == 1
    assert course_activity_type("road") == 10
    assert course_activity_type("gravel") == 143
    gpx = gpx_from_coords("A & B", [[1.5, 2.5, 10], [1.6, 2.6]])
    assert '<trkpt lat="1.5" lon="2.5"><ele>10</ele></trkpt>' in gpx
    assert "A &amp; B" in gpx

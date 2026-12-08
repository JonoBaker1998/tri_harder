import json
import threading
import urllib.error
import urllib.request

import pytest

from tri.model import Plan, Proposal, Race, Session
from tri.server import make_server
from tri.store import Store


@pytest.fixture
def server(tmp_path):
    static = tmp_path / "dist"
    static.mkdir()
    (static / "index.html").write_text("<html>app</html>")
    st = Store(tmp_path / "data")
    st.save_plan(Plan(None, [], [Session("tue", "2026-12-01", "run", "easy", "t", 45)]))
    st.save_proposals("2026-W49", [Proposal("p1", "c", "remove", "tue", {}, "r", "pending", None)])
    srv = make_server(st, 0, static, sync=lambda: 3)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield st, f"http://127.0.0.1:{srv.server_address[1]}"
    srv.shutdown()


def call(url, method="GET", body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, r.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


def test_bundle_endpoint(server):
    _, base = server
    code, body = call(base + "/api/bundle")
    assert code == 200 and "metrics" in json.loads(body)


def test_server_proposal_409(server):
    st, base = server
    assert call(base + "/api/proposals/2026-W49/p1", "POST", {"accept": True})[0] == 200
    plan_after = st.plan().to_dict()
    code, body = call(base + "/api/proposals/2026-W49/p1", "POST", {"accept": False})
    assert code == 409 and "error" in json.loads(body)
    assert st.plan().to_dict() == plan_after


def test_races_and_settings(server):
    st, base = server
    race = Race("r", "Local 10k", "2027-03-01").to_dict()
    assert call(base + "/api/races", "PUT", [race])[0] == 200
    assert st.races()[0].name == "Local 10k"
    st.save_settings({"max_hr": 190})
    assert call(base + "/api/settings", "PUT", {"rest_hr": 48})[0] == 200
    assert st.settings() == {"max_hr": 190, "rest_hr": 48}


def test_sync_endpoint(server):
    _, base = server
    code, body = call(base + "/api/sync", "POST", {})
    assert code == 200 and json.loads(body) == {"written": 3}


def test_spa_fallback(server):
    _, base = server
    code, body = call(base + "/plan")
    assert code == 200 and "app" in body


def raw(url, method, body: bytes, headers: dict):
    req = urllib.request.Request(url, data=body, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code


def test_rejects_cross_site_simple_post(server):
    st, base = server
    # A form/no-cors fetch from another website can only send text/plain etc. without a CORS preflight.
    code = raw(base + "/api/proposals/2026-W49/p1", "POST", b'{"accept": true}', {"Content-Type": "text/plain"})
    assert code == 415
    assert st.proposals("2026-W49")[0].status == "pending"


def test_rejects_foreign_host_header(server):
    _, base = server
    # DNS-rebinding: a page on evil.example resolving to 127.0.0.1 sends its own Host header.
    assert raw(base + "/api/bundle", "GET", None, {"Host": "evil.example:8787"}) == 403


def test_add_and_delete_manual_activity(server):
    st, base = server
    code, body = call(base + "/api/activities", "POST",
                      {"sport": "swim", "date": "2026-11-30", "duration_min": 45, "swim_min": 30, "distance_km": 1.8})
    assert code == 201
    a = json.loads(body)
    assert [x.id for x in st.activities()] == [a["id"]]
    assert call(base + f"/api/activities/{a['id']}", "DELETE")[0] == 200
    assert st.activities() == []


def test_add_activity_rejects_bad_input(server):
    st, base = server
    code, body = call(base + "/api/activities", "POST", {"sport": "yoga", "date": "2026-11-30", "duration_min": 30})
    assert code == 400 and "error" in json.loads(body)
    assert st.activities() == []


def test_cannot_delete_garmin_activity(server):
    from tri.model import Activity
    st, base = server
    st.save_activity(Activity("garmin-1", "garmin", "run", "r", "2026-11-30T07:00:00+01:00", 1800))
    assert call(base + "/api/activities/garmin-1", "DELETE")[0] == 404
    assert len(st.activities()) == 1

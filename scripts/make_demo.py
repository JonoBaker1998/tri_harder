"""Generate fake-but-plausible demo data so you can try the app before connecting Garmin.

Usage: TRI_DATA=demo-data .venv/bin/python scripts/make_demo.py
Then:  TRI_DATA=demo-data .venv/bin/python -m tri serve
"""
import math
import random
from datetime import date, timedelta

from tri.model import Activity, Phase, Plan, Proposal, Race, Session
from tri.store import Store
from tri.weeks import iso_week, next_week, week_bounds

rnd = random.Random(7)
st = Store.default()
today = date.today()
HOME = (52.3600, 4.8852)  # a park in Amsterdam — demo only


def loop(km: float, bearing: float) -> list[list[float]]:
    r = km / (2 * math.pi) / 111
    cx, cy = HOME[0] + r * math.cos(bearing), HOME[1] + r * math.sin(bearing) * 1.6
    return [[round(cx - r * math.cos(bearing + t), 6), round(cy - r * math.sin(bearing + t) * 1.6, 6)]
            for t in [i / 60 * 2 * math.pi for i in range(61)]]


WEEK = [(0, "swim", "technique", 45), (1, "run", "intervals", 50), (2, "bike", "endurance", 75),
        (3, "run", "easy", 40), (4, "swim", "endurance", 50), (5, "bike", "long", 150), (6, "run", "long", 80)]
sessions, acts = [], []
start_week = week_bounds(iso_week(today - timedelta(weeks=10)))[0]
for w in range(12):
    mon = start_week + timedelta(weeks=w)
    scale = 0.75 if w % 4 == 3 else 1 + w * 0.03
    for dow, sport, typ, mins in WEEK:
        d = mon + timedelta(days=dow)
        sid = f"{iso_week(d)}-{sport}-{dow}"
        planned = round(mins * scale)
        sessions.append(Session(sid, d.isoformat(), sport, typ, f"{typ.title()} {sport}", planned, None,
                                3 if typ in ("intervals", "tempo") else 2, ""))
        if d < today and rnd.random() > 0.15:
            actual = planned * rnd.uniform(0.7, 1.1)
            speed = {"run": 3.0, "bike": 8.0, "swim": 0.75}[sport] * rnd.uniform(0.92, 1.08)
            km = speed * actual * 60 / 1000
            acts.append(Activity(
                f"demo-{sid}", "garmin", sport, f"{['Morning', 'Lunch', 'Evening'][dow % 3]} {sport}",
                f"{d.isoformat()}T07:{rnd.randint(0, 59):02d}:00+01:00", actual * 60, actual * 58,
                speed * actual * 60, rnd.uniform(5, 300) if sport != "swim" else None,
                rnd.uniform(130, 158), rnd.uniform(165, 182), speed, rnd.uniform(170, 220) if sport == "bike" else None,
                [], [] if sport == "swim" else loop(km, rnd.uniform(0, 2 * math.pi))))
for a in acts:
    st.save_activity(a)
race = Race("costa-navarino-703-2027", "IRONMAN 70.3 Costa Navarino", "2027-10-24",
            "Costa Navarino, Greece", "70.3", "A", "", "Demo data", False)
st.save_races([race, Race("demo-10k", "City 10k", (today + timedelta(days=40)).isoformat(), "Amsterdam", "10k", "C")])
st.save_plan(Plan(race.id, [Phase("Base 1", start_week.isoformat(), (start_week + timedelta(weeks=12, days=-1)).isoformat(),
                                  "Aerobic base, swim technique, 6–8 h/week")], sessions))
nw = next_week(iso_week(today))
mon = week_bounds(nw)[0]
st.save_proposals(nw, [Proposal(
    "demo-1", today.isoformat(), "modify", f"{nw}-run-1", {"type": "tempo", "title": "Tempo run", "duration_min": 45,
                                                          "description": "15' easy, 20' at tempo, 10' easy"},
    "Your easy runs have looked comfortable at a lower heart rate. Time to add one quality session.")])
st.save_settings({"max_hr": 188, "rest_hr": 52, "home_bases": [{"name": "Home (demo)", "lat": HOME[0], "lon": HOME[1]}]})
(st.root / "reviews").mkdir(parents=True, exist_ok=True)
(st.root / "reviews" / f"{iso_week(today - timedelta(weeks=1))}.md").write_text(
    "# Demo review\n**Verdict:** On track. You did 9 of 10 planned hours.\n\n## What went well\nThe long ride was steady and you ate on time.\n\n"
    "## What slipped\nYou skipped Friday's swim.\n\n## Focus for next week\nProtect the swim sessions.\n")
print(f"Demo data written to {st.root}: {len(acts)} activities, {len(sessions)} planned sessions")

"""Plain data records stored as JSON in data/."""
from __future__ import annotations

from dataclasses import asdict, dataclass, field, fields
from typing import Any

SPORTS = ("swim", "bike", "run", "strength", "other")
SESSION_TYPES = ("easy", "endurance", "tempo", "intervals", "long", "brick", "technique", "strength", "rest")
PROPOSAL_KINDS = ("add", "remove", "modify", "replace_week", "replace_plan")


class _Record:
    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, d: dict[str, Any]):
        names = {f.name for f in fields(cls)}
        return cls(**{k: v for k, v in d.items() if k in names})


@dataclass
class Activity(_Record):
    id: str
    source: str  # garmin | file | strava | manual
    sport: str
    name: str
    start: str  # ISO 8601 local time with offset
    duration_s: float
    moving_s: float | None = None
    distance_m: float | None = None
    elevation_gain_m: float | None = None
    avg_hr: float | None = None
    max_hr: float | None = None
    avg_speed_mps: float | None = None
    avg_power_w: float | None = None
    laps: list[dict] = field(default_factory=list)
    polyline: list[list[float]] = field(default_factory=list)

    @property
    def date(self) -> str:
        return self.start[:10]

    @property
    def active_s(self) -> float:
        """Training time. Swims count only time swimming (pool rests excluded); other sports count elapsed time."""
        if self.sport == "swim" and self.moving_s:
            return self.moving_s
        return self.duration_s


@dataclass
class Session(_Record):
    id: str
    date: str
    sport: str
    type: str
    title: str
    duration_min: float
    distance_km: float | None = None
    intensity: int = 2
    description: str = ""


@dataclass
class Phase(_Record):
    name: str
    start: str
    end: str
    focus: str = ""


@dataclass
class Plan:
    goal_race_id: str | None = None
    phases: list[Phase] = field(default_factory=list)
    sessions: list[Session] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "goal_race_id": self.goal_race_id,
            "phases": [p.to_dict() for p in self.phases],
            "sessions": [s.to_dict() for s in self.sessions],
        }

    @classmethod
    def from_dict(cls, d: dict[str, Any]) -> "Plan":
        return cls(
            goal_race_id=d.get("goal_race_id"),
            phases=[Phase.from_dict(p) for p in d.get("phases", [])],
            sessions=[Session.from_dict(s) for s in d.get("sessions", [])],
        )


@dataclass
class Race(_Record):
    id: str
    name: str
    date: str
    location: str = ""
    distance: str = ""
    priority: str = "B"  # A | B | C
    url: str = ""
    notes: str = ""
    date_confirmed: bool = True


@dataclass
class Proposal(_Record):
    id: str
    created: str
    kind: str
    target: str | None
    payload: dict
    reason: str
    status: str = "pending"  # pending | accepted | rejected
    decided_at: str | None = None

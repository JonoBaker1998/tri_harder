"""File-backed storage for everything in data/ (gitignored)."""
from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

from .model import Activity, Plan, Proposal, Race


class Store:
    def __init__(self, root: Path | str):
        self.root = Path(root)

    @classmethod
    def default(cls) -> "Store":
        return cls(os.environ.get("TRI_DATA", "data"))

    # helpers
    def _read(self, rel: str, default: Any) -> Any:
        p = self.root / rel
        if not p.exists():
            return default
        return json.loads(p.read_text(encoding="utf-8"))

    def _write(self, rel: str, data: Any) -> None:
        p = self.root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_suffix(p.suffix + ".tmp")
        tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
        tmp.replace(p)

    def _texts(self, folder: str, suffix: str) -> dict[str, str]:
        d = self.root / folder
        if not d.is_dir():
            return {}
        return {p.stem: p.read_text(encoding="utf-8") for p in sorted(d.glob(f"*{suffix}"))}

    # activities
    def activities(self) -> list[Activity]:
        d = self.root / "activities"
        if not d.is_dir():
            return []
        acts = [Activity.from_dict(json.loads(p.read_text(encoding="utf-8"))) for p in d.glob("*.json")]
        return sorted(acts, key=lambda a: a.start)

    def save_activity(self, a: Activity) -> None:
        self._write(f"activities/{a.id}.json", a.to_dict())

    def delete_activity(self, activity_id: str) -> bool:
        p = self.root / "activities" / f"{activity_id}.json"
        if p.parent != self.root / "activities" or not p.is_file():
            return False
        p.unlink()
        return True

    # plan
    def plan(self) -> Plan:
        return Plan.from_dict(self._read("plan.json", {}))

    def save_plan(self, plan: Plan) -> None:
        self._write("plan.json", plan.to_dict())

    # races
    def races(self) -> list[Race]:
        return [Race.from_dict(r) for r in self._read("races.json", [])]

    def save_races(self, races: list[Race]) -> None:
        self._write("races.json", [r.to_dict() for r in races])

    # proposals
    def proposals(self, week: str) -> list[Proposal]:
        return [Proposal.from_dict(p) for p in self._read(f"proposals/{week}.json", [])]

    def all_proposals(self) -> dict[str, list[Proposal]]:
        d = self.root / "proposals"
        if not d.is_dir():
            return {}
        return {p.stem: self.proposals(p.stem) for p in sorted(d.glob("*.json"))}

    def save_proposals(self, week: str, proposals: list[Proposal]) -> None:
        self._write(f"proposals/{week}.json", [p.to_dict() for p in proposals])

    # settings
    def settings(self) -> dict:
        return self._read("settings.json", {})

    def save_settings(self, settings: dict) -> None:
        self._write("settings.json", settings)

    # claude-written text
    def garmin_pushed(self) -> dict:
        """Planned session id -> the Garmin workout it was sent as."""
        return self._read("garmin_pushed.json", {})

    def save_garmin_pushed(self, pushed: dict) -> None:
        self._write("garmin_pushed.json", pushed)

    def reviews(self) -> dict[str, str]:
        return self._texts("reviews", ".md")

    def notes(self) -> dict[str, str]:
        return self._texts("notes", ".md")

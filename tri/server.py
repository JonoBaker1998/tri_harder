"""Local server: serves the built web app and a small JSON API for writes. Binds to localhost only."""
from __future__ import annotations

import json
import re
from datetime import date, datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Callable

from .bundle import build_bundle
from .garmin_push import push_course, push_workout
from .manual import manual_activity
from .model import Race
from .plan import ProposalError, decide
from .store import Store

_PROPOSAL = re.compile(r"^/api/proposals/(\d{4}-W\d{2})/([\w.-]+)$")
_MANUAL = re.compile(r"^/api/activities/(manual-[\w-]+)$")


class Handler(SimpleHTTPRequestHandler):
    store: Store
    sync: Callable[[], int]
    garmin: Callable[[], object]  # returns a logged-in garminconnect client

    def log_message(self, fmt, *args):  # quieter console
        pass

    def _json(self, code: int, obj) -> None:
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        return json.loads(self.rfile.read(n) or b"null")

    def _host_ok(self) -> bool:
        # Blocks DNS-rebinding: only answer requests addressed to this machine by name.
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0].strip("[]")
        return host in ("localhost", "127.0.0.1", "::1")

    def _guard(self, write: bool) -> bool:
        """Return True if the request may proceed; otherwise send the error."""
        if not self._host_ok():
            self._json(403, {"error": "forbidden host"})
            return False
        # Other websites can't send application/json to us without a CORS preflight, which we never grant.
        if write and (self.headers.get("Content-Type") or "").split(";")[0].strip() != "application/json":
            self._json(415, {"error": "expected application/json"})
            return False
        return True

    def do_GET(self):
        if not self._guard(write=False):
            return
        path = self.path.split("?")[0]
        if path == "/api/bundle":
            return self._json(200, build_bundle(self.store, date.today()))
        if path.startswith("/api/"):
            return self._json(404, {"error": "not found"})
        if not (Path(self.directory) / path.lstrip("/")).is_file():
            self.path = "/index.html"  # single-page app fallback
        return super().do_GET()

    def do_POST(self):
        if not self._guard(write=True):
            return
        path = self.path.split("?")[0]
        m = _PROPOSAL.match(path)
        if m:
            try:
                accept = bool((self._body() or {}).get("accept"))
                p = decide(self.store, m[1], m[2], accept, datetime.now().isoformat(timespec="seconds"))
                return self._json(200, p.to_dict())
            except ProposalError as e:
                return self._json(409, {"error": str(e)})
        if path == "/api/activities":
            try:
                a = manual_activity(self._body() or {})
            except (ValueError, AttributeError) as e:
                return self._json(400, {"error": str(e)})
            self.store.save_activity(a)
            return self._json(201, a.to_dict())
        if path in ("/api/garmin/workout", "/api/garmin/course"):
            return self._send_to_garmin(path, self._body() or {})
        if path == "/api/sync":
            try:
                return self._json(200, {"written": self.sync()})
            except Exception as e:  # Garmin login/network problems
                return self._json(502, {"error": f"Garmin sync failed: {e}"})
        return self._json(404, {"error": "not found"})

    def _send_to_garmin(self, path: str, body: dict):
        try:
            if path == "/api/garmin/workout":
                s = next((x for x in self.store.plan().sessions if x.id == body.get("session_id")), None)
                if s is None:
                    return self._json(404, {"error": "That session is no longer in the plan."})
                return self._json(200, push_workout(self.garmin(), self.store, s, self.store.settings()))
            return self._json(200, push_course(self.garmin(), str(body.get("name") or "tri_harder route"),
                                               body.get("coords") or [], str(body.get("sport") or "run")))
        except ValueError as e:
            return self._json(400, {"error": str(e)})
        except Exception as e:  # Garmin login/network/API changes
            return self._json(502, {"error": f"Garmin Connect said no: {e}"})

    def do_PUT(self):
        if not self._guard(write=True):
            return
        path = self.path.split("?")[0]
        try:
            body = self._body()
            if path == "/api/races":
                self.store.save_races([Race.from_dict(r) for r in body])
                return self._json(200, {"ok": True})
            if path == "/api/settings":
                self.store.save_settings({**self.store.settings(), **body})
                return self._json(200, {"ok": True})
        except (TypeError, ValueError, AttributeError) as e:
            return self._json(400, {"error": f"bad request: {e}"})
        return self._json(404, {"error": "not found"})


    def do_DELETE(self):
        if not self._guard(write=True):
            return
        m = _MANUAL.match(self.path.split("?")[0])  # only manually added activities can be deleted
        if m and self.store.delete_activity(m[1]):
            return self._json(200, {"ok": True})
        return self._json(404, {"error": "not found"})


class LocalServer(ThreadingHTTPServer):
    daemon_threads = True

    def server_bind(self):
        # HTTPServer.server_bind does a reverse-DNS lookup (getfqdn) that can hang ~30s on macOS.
        import socketserver

        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = "localhost", self.server_address[1]


def _garmin_login():
    from .garmin import login

    return login()


def make_server(store: Store, port: int, static_dir: Path, sync: Callable[[], int],
                garmin: Callable[[], object] = _garmin_login) -> "LocalServer":
    handler = type("BoundHandler", (Handler,), {"store": store, "sync": staticmethod(sync), "garmin": staticmethod(garmin)})
    return LocalServer(("127.0.0.1", port), partial(handler, directory=str(static_dir)))

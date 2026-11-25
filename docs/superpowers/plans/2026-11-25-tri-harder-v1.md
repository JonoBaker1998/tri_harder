# tri_harder v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A personal triathlon app: Garmin activities → log, Claude-drafted plan with weekly approved proposals, on-track analysis, race countdowns, discovery route loops; local and GitHub Pages.

**Architecture:** Python package `tri` owns data (JSON in gitignored `data/`), Garmin sync, file import, all metrics, a stdlib local server and encrypted publishing. A Vite/React/TS app in `web/` renders one "bundle" (data + precomputed metrics) fetched from the local server or decrypted from `public/data.enc` on Pages. Claude Code slash commands read `tri summary` output and write proposals/reviews/notes.

**Tech Stack:** Python 3.11 (`/usr/local/bin/python3.11`, venv `.venv`), garminconnect, fitdecode, gpxpy, cryptography, pytest; Node (brew), Vite, React 18, TypeScript, vitest, Leaflet/react-leaflet, Recharts, marked.

**Spec:** `docs/superpowers/specs/2026-11-25-tri-harder-design.md`

## Global Constraints

- Repo is public: `data/`, `.env`, `.garminconnect/`, `.venv/`, `node_modules/`, `web/dist/` are gitignored; only `public/data.enc` (encrypted) holds athlete data in git.
- No paid services. ORS key lives only in browser localStorage. App never calls Claude.
- Activities with `source: "strava"` are never included in `tri summary` output.
- Every Claude change to the plan is a proposal with status `pending|accepted|rejected`.
- Encryption: AES-256-GCM, PBKDF2-SHA256, 310000 iterations, 16-byte salt, 12-byte IV. File layout: `b"TRI1" + salt + iv + ciphertext_with_tag`.
- Week ids are ISO weeks, format `YYYY-Www` (e.g. `2026-W48`).
- Sports: `swim|bike|run|strength|other`. Session types: `easy|endurance|tempo|intervals|long|brick|technique|strength|rest`.
- On-track: last 2 completed weeks' overall compliance ≥0.85 green, ≥0.65 amber, else red; TSB < −30 forces at least amber and adds reason "overreaching"; no planned sessions in those weeks → `unknown`.
- Session done = matched activity duration ≥ 80% of planned.
- Seed race: "IRONMAN 70.3 Costa Navarino", 2027-10-24, priority A, `date_confirmed: false`.
- Local server port 8787.

## Review Focus

- Activities with no HR and/or no GPS (pool swim, indoor trainer) → load falls back to duration factor; map section hidden, no crash. (Tasks 2, 6)
- ISO week edges: 2026 has 53 ISO weeks; `2026-W53` = 2026-12-28..2027-01-03. (Task 1)
- Empty data (no plan, no races, no activities) → bundle builds, on-track `unknown`, every screen shows an empty state. (Tasks 2, 6)
- Wrong passphrase or corrupt `data.enc` → visible "couldn't unlock" message, retry allowed. (Task 5)
- Proposal targeting a session that no longer exists, or deciding an already-decided proposal → HTTP 409 with message, plan unchanged. (Task 4)

---

### Task 1: Foundation — repo hygiene, model, store, weeks, file import, CLI skeleton

**Files:**
- Modify: `.gitignore` (append privacy entries above)
- Create: `pyproject.toml`, `tri/__init__.py`, `tri/__main__.py`, `tri/model.py`, `tri/store.py`, `tri/weeks.py`, `tri/importers.py`, `tri/cli.py`
- Test: `tests/test_weeks.py`, `tests/test_store.py`, `tests/test_importers.py`, `tests/fixtures/run.gpx`

**Interfaces:**
- Produces:
  - `model.Activity` dataclass: `id: str, source: str, sport: str, name: str, start: str (ISO local with offset), duration_s: float, moving_s: float|None, distance_m: float|None, elevation_gain_m: float|None, avg_hr: float|None, max_hr: float|None, avg_speed_mps: float|None, avg_power_w: float|None, laps: list[dict], polyline: list[list[float]]  # [lat, lon]`; plus `Session(id, date, sport, type, title, duration_min, distance_km|None, intensity: int, description)`, `Phase(name, start, end, focus)`, `Plan(goal_race_id|None, phases, sessions)`, `Race(id, name, date, location, distance, priority, url, notes, date_confirmed)`, `Proposal(id, created, kind, target|None, payload: dict, reason, status, decided_at|None)`. Each has `to_dict()` and classmethod `from_dict(d)`.
  - `store.Store(root: Path)`: `activities() -> list[Activity]`, `save_activity(a)`, `plan() -> Plan` (empty Plan if missing), `save_plan(p)`, `races() -> list[Race]`, `save_races(rs)`, `proposals(week) -> list[Proposal]`, `all_proposals() -> dict[str, list[Proposal]]`, `save_proposals(week, ps)`, `settings() -> dict`, `save_settings(d)`, `reviews() -> dict[str,str]`, `notes() -> dict[str,str]`. `Store.default()` uses env `TRI_DATA` or `./data`.
  - `weeks.iso_week(d: date) -> str`, `weeks.week_bounds(week: str) -> tuple[date, date]`, `weeks.previous_week(week) -> str`, `weeks.next_week(week) -> str`.
  - `importers.import_file(path: Path) -> Activity` for `.gpx` and `.fit`; id = `file-<sha1 of bytes>[:12]`; `importers.simplify(points, max_points=500) -> list` (keep first/last, even stride).
  - CLI `python -m tri {import FILES..., seed}`; `seed` writes the seed race if `races.json` absent.

- [ ] **Step 1:** Append to `.gitignore`: `data/`, `.env`, `.garminconnect/`, `.venv/`, `node_modules/`, `web/dist/`, `.DS_Store`. Create `.venv` with python3.11, `pip install -e .[dev]`.
- [ ] **Step 2: Failing tests**
  - `test_iso_week_edges`: `iso_week(date(2026,12,31)) == "2026-W53"`, `week_bounds("2026-W53") == (date(2026,12,28), date(2027,1,3))`, `next_week("2026-W53") == "2027-W01"`.
  - `test_store_roundtrip(tmp_path)`: save/load Activity, Plan, Race, Proposal equal by `to_dict`; `Store(tmp_path).plan()` on empty dir returns `Plan(None, [], [])`.
  - `test_import_gpx`: fixture run.gpx (≥3 trackpoints with time, ~1 km) → sport `run` (from `<type>` or default `run`), distance within 5% of known, `len(polyline) >= 2`, no HR → `avg_hr is None`.
  - `test_import_idempotent`: importing same file twice yields same id.
- [ ] **Step 3:** Run `pytest -q` → FAIL. Implement. Run → PASS.
- [ ] **Step 4:** Commit `feat: python foundation (model, store, weeks, importers)`.

### Task 2: Metrics and summary

**Files:**
- Create: `tri/metrics.py`; modify `tri/cli.py` (add `summary`)
- Test: `tests/test_metrics.py`

**Interfaces:**
- Consumes: Task 1 model/store/weeks.
- Produces:
  - `activity_load(a: Activity, settings: dict) -> float`: Banister TRIMP `minutes * hr_r * 0.64 * e^(1.92*hr_r)` with `hr_r = (avg-rest)/(max-rest)` when `avg_hr`, `settings["max_hr"]`, `settings["rest_hr"]` exist; else `minutes * FACTOR[sport]` with `{run: 1.0, bike: 0.8, swim: 0.9, strength: 0.6, other: 0.5}`.
  - `fitness_series(activities, settings, end: date, days=180) -> list[dict(date, load, ctl, atl, tsb)]`; EWMA with `k = 1 - e^(-1/τ)`, τ 42/7.
  - `match_sessions(plan, activities, today: date) -> dict` with keys `sessions: {session_id: {"status": done|partial|missed|upcoming, "activity_id": str|None}}`, `extras: [activity_id]`. Same sport same date first, then ±1 day for leftovers; one activity per session.
  - `week_compliance(plan, activities, week) -> dict(week, by_sport: {sport: {planned_min, actual_min}}, compliance: float|None)` (actual capped at planned per session for compliance; None if nothing planned).
  - `on_track(plan, activities, settings, today) -> dict(status, compliance, tsb, reasons: list[str])` per Global Constraints.
  - `week_summary(store, week, today) -> dict` (compact JSON for Claude: week compliance, sessions with status, activities (no polylines, no strava), fitness last 14 days, on_track, races).
  - CLI `python -m tri summary [--week W] [--weeks N]` prints JSON (default: last completed week, N=1).
- [ ] **Step 1: Failing tests**
  - `test_load_fallback_without_hr`: 60-min swim, no HR → 54.0.
  - `test_load_trimp`: 60-min run, avg 150, rest 50, max 190 → `pytest.approx(60*(100/140)*0.64*exp(1.92*100/140), rel=1e-6)`.
  - `test_matching`: planned run Tue 45 min; activity run Tue 40 min → done; planned bike Wed 60, activity bike Thu 30 → partial via ±1 day; planned swim Mon with no activity and today after → missed; unmatched strength → in extras.
  - `test_on_track_unknown_when_empty`: empty plan → status `unknown`.
  - `test_on_track_amber_overreaching`: compliance 0.9 but TSB −35 → `amber`, `"overreaching" in reasons`.
  - `test_summary_excludes_strava`: a `source="strava"` activity absent from `week_summary` output.
- [ ] **Step 2:** Run → FAIL; implement; run → PASS.
- [ ] **Step 3:** Commit `feat: training metrics and weekly summary`.

### Task 3: Garmin sync adapter

**Files:**
- Create: `tri/garmin.py`; modify `tri/cli.py` (add `sync`)
- Test: `tests/test_garmin.py`, `tests/fixtures/garmin_activity.json` (hand-written summary shaped like garminconnect `get_activities` item: `activityId, activityName, activityType.typeKey, startTimeLocal, startTimeGMT, duration, movingDuration, distance, elevationGain, averageHR, maxHR, averageSpeed, avgPower`)

**Interfaces:**
- Produces:
  - `garmin.to_activity(summary: dict, polyline: list[list[float]]) -> Activity`, id `garmin-<activityId>`; type mapping: keys containing `running|trail_running|treadmill` → run, `cycling|biking|virtual_ride|indoor_cycling` → bike, `swimming|lap_swimming|open_water` → swim, `strength` → strength, else other.
  - `garmin.sync(store, since: date) -> int` (count written): login via `garminconnect.Garmin` using tokens in `~/.garminconnect` else env `GARMIN_EMAIL`/`GARMIN_PASSWORD` (from `.env` via simple parser) else interactive prompt (MFA prompt supported via `prompt_mfa`); fetch `get_activities_by_date(since, today)`; polyline from `get_activity_details(id)["geoPolylineDTO"]["polyline"]` (lat/lon keys), simplified; overwrite by id (idempotent). Updates `settings["last_sync"]`.
  - CLI `python -m tri sync [--since YYYY-MM-DD]` default since = last_sync − 2 days, or 84 days ago on first run.
- [ ] **Step 1: Failing tests** `test_to_activity_maps_fields` (fixture → sport, seconds, metres, id), `test_type_mapping` (table of typeKeys), `test_sync_idempotent` (fake client object injected: `sync(store, since, client=fake)` twice → one file per activity).
- [ ] **Step 2:** FAIL → implement (client param defaults to real login) → PASS.
- [ ] **Step 3:** Commit `feat: garmin sync adapter`.

### Task 4: Plan proposals, local server, publish/bundle

**Files:**
- Create: `tri/plan.py`, `tri/bundle.py`, `tri/server.py`, `tri/publish.py`; modify `tri/cli.py` (`serve`, `publish`)
- Test: `tests/test_plan.py`, `tests/test_server.py`, `tests/test_publish.py`

**Interfaces:**
- Produces:
  - `plan.apply_proposal(plan: Plan, p: Proposal) -> Plan` — kinds: `add` (payload = session dict), `remove` (target id), `modify` (target id, payload = partial fields), `replace_week` (payload = {week, sessions}; drop sessions in week bounds, add new), `replace_plan` (payload = full plan dict). Raises `ProposalError` if target missing.
  - `plan.decide(store, week, proposal_id, accept: bool, now) -> Proposal`; raises `ProposalError` if already decided.
  - `bundle.build_bundle(store, today, privacy_m: float = 0) -> dict` keys: `generated, settings (minus keys starting "secret"), activities, plan, races, proposals, reviews, notes, metrics {fitness, weeks (last 16 + next 4), sessions, extras, on_track}`. `privacy_m>0` trims polyline points within that radius of any `settings["home_bases"][i]` `{name, lat, lon}` at the start and end of each track.
  - `server.make_server(store, port, static_dir) -> ThreadingHTTPServer`. Routes: `GET /api/bundle`, `POST /api/proposals/<week>/<id>` body `{"accept": bool}` → 200 proposal | 409 `{"error"}`, `PUT /api/races` (list), `PUT /api/settings` (dict, merged), `POST /api/sync` → `{"written": n}` | 502 error; everything else served from `web/dist` with SPA fallback to `index.html`.
  - `publish.encrypt(data: bytes, passphrase: str) -> bytes`, `publish.decrypt(blob, passphrase) -> bytes`, CLI `python -m tri publish` → `public/data.enc` with `privacy_m=300`, passphrase from `TRI_PASSPHRASE` or getpass. Also writes `tests/fixtures/sample.enc` helper via `python -m tri publish --fixture` (passphrase `"test-pass"`, bundle `{"hello":"world"}`) for Task 5's cross-language test.
- [ ] **Step 1: Failing tests**
  - `test_replace_week` keeps sessions outside week, replaces inside.
  - `test_modify_missing_target_raises`.
  - `test_decide_twice_raises`.
  - `test_server_proposal_409` (start server on port 0 in thread, decide twice → second 409, plan file unchanged).
  - `test_bundle_empty_store` → `metrics.on_track.status == "unknown"`, lists empty.
  - `test_privacy_trim`: track starting at home base loses points within 300 m.
  - `test_encrypt_roundtrip` and `test_wrong_passphrase_raises`.
- [ ] **Step 2:** FAIL → implement → PASS. Commit `feat: proposals, local server, encrypted publish`.

### Task 5: Web app shell, data loading, dashboard, activities, races

**Files:**
- Create: `web/` via Vite react-ts template (`npm create vite@latest web -- --template react-ts`), add deps `react-router-dom leaflet react-leaflet recharts marked`, dev `vitest`. `web/vite.config.ts` `base: './'`, dev proxy `/api` → `http://localhost:8787`.
- Create: `web/src/types.ts` (Bundle mirroring Task 4 keys), `web/src/crypto.ts`, `web/src/data.ts`, `web/src/format.ts`, `web/src/App.tsx` (router + nav: Today, Plan, Activities, Analysis, Races, Routes, Settings), `web/src/pages/{Today,Activities,ActivityDetail,Races,Settings}.tsx`, `web/src/components/{Countdown,TrackMap,OnTrack,Unlock}.tsx`, `web/src/styles.css`.
- Test: `web/src/crypto.test.ts`, `web/src/format.test.ts`

**Interfaces:**
- Consumes: bundle JSON (Task 4), `tests/fixtures/sample.enc`.
- Produces: `decryptBundle(buf: ArrayBuffer, pass: string): Promise<unknown>` (throws `UnlockError`); `loadBundle(pass?: string): Promise<{mode: 'local'|'pages', bundle: Bundle}>` — try `GET api/bundle`; on failure fetch `data.enc` (needs pass); `useData()` React context with `{mode, bundle, refresh()}`; `format.duration(s)`, `format.pace(mps, sport)` (run min/km, swim min/100m, bike km/h), `format.daysUntil(iso, today)`.
- Pages: Today (countdowns of future races sorted, A first; on-track light + reasons; this week planned vs done per sport; today's sessions; latest review rendered with marked; pending proposals count link). Activities (filter by sport, newest first) and detail (stats, laps table, TrackMap only if polyline ≥2, matched session, note). Races (list + countdown; add/edit/delete form only in local mode via `PUT /api/races`; "date unconfirmed" badge). Settings (max/rest HR, home bases with map click, ORS key → localStorage, Sync button + last sync in local mode, forget passphrase). Unlock screen in pages mode with error text "Couldn't unlock — check the passphrase." and retry.
- [ ] **Step 1:** `brew install node` if missing. Scaffold, install.
- [ ] **Step 2: Failing tests** `decrypts python fixture` (`sample.enc`, "test-pass" → `{hello:"world"}`), `wrong passphrase throws UnlockError`, `pace formats run 3.333 m/s as "5:00 /km"`, `daysUntil("2027-10-24", "2026-11-25") === 333`.
- [ ] **Step 3:** FAIL → implement → PASS (`npx vitest run`), `npm run build` succeeds.
- [ ] **Step 4:** Manual check with `python -m tri serve` + seeded data: all pages render with empty and sample data. Commit `feat: web shell, dashboard, activities, races`.

### Task 6: Plan screen and Claude Code commands

**Files:**
- Create: `web/src/pages/Plan.tsx`, `web/src/components/{SessionCard,ProposalCard}.tsx`, `web/src/plan.ts`; `.claude/commands/{draft-plan,weekly-review,activity-note}.md`
- Test: `web/src/plan.test.ts`

**Interfaces:**
- Produces: `plan.groupByWeek(sessions): Map<string, Session[]>` (ISO week keys, JS implementation must agree with Python for `2026-12-31` → `2026-W53`); `plan.describeProposal(p, plan): {title, before?: Session, after?: Session|Session[]}`.
- Plan page: weeks list starting current week, phase band, sessions coloured by sport with status from `metrics.sessions`; pending proposals at top with before → after and Accept/Reject (local mode; POST then `refresh()`); 409 shows message.
- Commands (Markdown prompts, use `$ARGUMENTS`): each runs `.venv/bin/python -m tri summary ...` first, never reads `data/activities` files with `source` strava, writes only to `data/proposals/`, `data/reviews/`, `data/notes/` with the exact JSON shape of `Proposal.to_dict`. `/draft-plan` writes one `replace_plan` proposal (phases to the A race or a 4-week general block; detailed sessions for next 2 weeks; later weeks as phase volume targets). `/weekly-review` runs `tri sync` (ignore failure, say so), writes review for the last completed week and a `replace_week` for next week plus optional `modify/remove`. `/activity-note` writes ≤150 words.
- [ ] **Step 1: Failing tests** `groupByWeek puts 2026-12-31 in 2026-W53`, `describeProposal modify returns before and after`.
- [ ] **Step 2:** FAIL → implement → PASS; commit `feat: plan screen and claude commands`.

### Task 7: Analysis screen

**Files:** Create `web/src/pages/Analysis.tsx`, `web/src/charts/{WeeklyVolume,Fitness,Compliance}.tsx`.
- Read the `dataviz` skill before writing chart code. Weekly volume stacked by sport (hours), CTL/ATL/TSB lines (180 days), compliance % bars per week with 85/65 reference lines, reviews archive (rendered Markdown, newest first). Empty states for each.
- [ ] **Step 1:** Implement; `npm run build` passes; manual check. Commit `feat: analysis screen`.

### Task 8: Routes

**Files:** Create `web/src/routes/{geo,ors,overpass,generate,gpx}.ts`, `web/src/pages/Routes.tsx`
- Test: `web/src/routes/generate.test.ts`, `web/src/routes/gpx.test.ts`

**Interfaces:**
- `geo.haversine(a: LatLon, b: LatLon): number` (m); `geo.bearing(a,b): number`.
- `ors.roundTrip(start, profile, lengthM, seed, key): Promise<RouteResult>` and `ors.directions(points, profile, key): Promise<RouteResult>`; profiles: run → `foot-walking`, road → `cycling-road`, gravel → `cycling-mountain`; `RouteResult = {coords: [lat, lon, ele?][], distanceM, ascentM}`; request `elevation: true`.
- `overpass.findPois(start, radiusM, sport): Promise<Poi[]>` (`Poi = {name, lat, lon, kind}`; tags: leisure=park, natural=beach|peak, tourism=viewpoint|attraction, historic=*, waterway=riverbank/coastline proximity via named `natural=water`; bike adds `route=bicycle` relation centroids), named only, deduplicated.
- `generate.pickWaypointSets(start, pois, targetM, n=3): Poi[][]` — pure: candidate POIs at distance between `0.15*targetM` and `0.4*targetM`, each set 1–3 POIs ≥60° apart in bearing, ordered by bearing so the loop doesn't cross itself; deterministic for same input.
- `generate.filterByLength(routes, targetM, tol=0.15)`.
- `gpx.toGpx(name, coords): string`.
- Page: start picker (home bases, Nominatim search, map click, geolocation), sport, distance slider (run 3–30 km, bike 15–150 km), Generate → up to 3 round-trip + up to 3 discovery candidates in parallel, list with distance/ascent/POIs, map highlight, GPX download. Missing ORS key → message linking to Settings. Nominatim: debounce 1s, max 1 req/s.
- [ ] **Step 1: Failing tests** `pickWaypointSets respects distance band and 60° separation`, `deterministic output`, `filterByLength drops 30% off`, `toGpx contains trkpt count == coords length and escapes "&" in name`.
- [ ] **Step 2:** FAIL → implement → PASS; build; commit `feat: route discovery`.

### Task 9: GitHub Pages deploy and README

**Files:** Create `.github/workflows/pages.yml`, `public/.gitkeep`; modify `README.md`, `web/vite.config.ts` if needed.
- Workflow on push to `main`: setup node 20, `npm ci && npm run build` in `web/`, copy `public/data.enc` (if present) into `web/dist/`, deploy with `actions/upload-pages-artifact` + `actions/deploy-pages`.
- README: setup (venv, node), `seed`, `sync`, `serve`, Claude commands weekly routine, `publish` + push, enabling Pages (Settings → Pages → GitHub Actions), ORS free key, privacy notes, Strava backup as future.
- [ ] **Step 1:** Validate workflow YAML parses (`python -c "import yaml..."` or careful review); full test suites pass (`pytest -q`, `npx vitest run`); commit `chore: pages deploy and docs`.

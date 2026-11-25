# tri_harder — design

Date: 2026-11-25 · Status: approved in conversation (user said "proceed", building allowed as long as it costs nothing)

## Intent and the why

A personal triathlon training app for one athlete (the repo owner). Two reasons it exists:

1. **Training that is personal and tied to actual performance.** Not a static plan: a plan that is
   checked every week against what was actually done, and adjusted. The central question the app
   answers is **"am I on track?"**
2. **Discovering places through running and cycling loops.** Route suggestions from wherever the
   athlete is (home, a hotel, a new city), so a training run doubles as exploring.

There is no fixed race yet. IRONMAN 70.3 Costa Navarino (Greece, late October; 2026 edition was
25 Oct 2026) is the likely goal, so the app must work both with a goal race and without one.

## Goals

- Activity log fed from Garmin, readable and pleasant: list, per-activity detail with map and stats.
- Training plan: Claude drafts a block; once a week Claude reviews the past week and proposes next
  week's sessions and any changes; the athlete accepts/rejects each proposal in the app.
- Deterministic analysis without Claude: planned vs. actual per week and sport, fitness/fatigue
  trend, an on-track indicator.
- Claude-written notes: weekly review, optional per-activity notes.
- Race calendar with countdowns; races have priority A/B/C; the A race anchors the plan.
- Route suggestions: run and bike loops of a chosen distance from a chosen start point, preferring
  "interesting/popular" ways, exportable as GPX to load onto the Garmin watch.
- Runs locally; also viewable on GitHub Pages (e.g. from a phone).

## Non-goals (v1)

- Swim or hike routes (README mentions them; user asked for run and cycle).
- Multiple users, accounts, social features.
- Calling the paid Claude API (kept as a possible later add-on; design must not block it).
- Pushing workouts to the Garmin watch automatically (GPX export only).
- Strava as the primary data source (it is the backup; see below).

## Anti-goals (failure even if it works)

- **Leaking personal data.** The GitHub repo is **public**. Raw activities, GPS tracks (which reveal
  home address), health data, plans and Garmin credentials must never be committed in plain text.
- **Costing money.** Everything must run on free tiers: GitHub Pages/Actions on a public repo, free
  map/routing services, Claude Code under the existing Pro subscription.
- **Claude changing the plan behind the athlete's back.** Every Claude change is a proposal.
- **Sending Strava API data to Claude.** Strava's 2024 API agreement bans using API data in AI
  models; whether personal inference is allowed is unresolved. Strava data never goes into a
  Claude command's input.

## Constraints found during recon

- Garmin's official API is for approved businesses only. We use the unofficial `garminconnect`
  Python library (logs in as the user, caches tokens). It can break when Garmin changes things, so
  it sits behind an adapter, and a manual fallback (import .fit/.gpx/.tcx files exported from
  Garmin Connect) is part of v1.
- Claude Pro has no API access. Claude Code is covered by Pro, so Claude runs as **slash commands in
  this repo**, invoked by the athlete (e.g. Sunday evening). The app never calls Claude.
- Strava heatmap, Garmin popularity routing and Komoot have no usable public API for "hot routes".
  "Popular" is approximated (see Routes).
- Machine: Python 3.11 at `/usr/local/bin/python3.11` (default `python3` is 3.7 — too old);
  Homebrew present; Node not installed (install via `brew install node`, free). No `gh` CLI.

## Approaches considered

1. **Static frontend + local Python helper + Claude Code commands (chosen).** Python does Garmin
   sync, metrics, a tiny local server for writes (approve proposals, edit races, trigger sync), and
   encrypted publishing. A static React app reads JSON. Claude Code commands read/write JSON and
   Markdown in `data/`. Works offline-ish, free, fits Pages. Trade-off: weekly review is manual (you
   run the command), and the Pages copy is read-only.
2. **Static app only, everything in the browser.** Garmin's unofficial login can't run in a browser
   (CORS, credentials), and Claude Code needs files on disk. Ruled out.
3. **Hosted backend (e.g. a server or serverless functions with a DB).** Would allow automatic
   weekly runs and phone edits, but needs paid hosting or the Claude API, and stores health data in
   the cloud. Against the cost and privacy anti-goals. Possible later.

The user chose Garmin-first with Strava as backup, Claude Code over the API, and Claude-drafted plan
with weekly proposals approved by the athlete. The rest of approach 1 is Claude's call, stated here.

## Architecture

```
Garmin Connect ──(garminconnect)──▶ python -m tri sync ──▶ data/  (gitignored, plain JSON/MD)
.fit/.gpx files ──▶ python -m tri import <files> ──────────▶   │
                                                               ├──▶ Claude Code: /draft-plan, /weekly-review, /activity-note
                                                               │        (read data + `tri summary`, write proposals/reviews/notes)
                                                               ├──▶ python -m tri serve  → http://localhost:8787 (app + write API)
                                                               └──▶ python -m tri publish → public/data.enc (encrypted, committed)
GitHub Pages ──▶ same static app, read-only, loads data.enc, asks for passphrase
```

### Repo layout (builder may adjust)

- `tri/` — Python package (3.11, venv at `.venv`). Modules: `garmin.py` (adapter), `importers.py`
  (fit/gpx/tcx), `model.py` (dataclasses + JSON schema), `metrics.py` (load, CTL/ATL/TSB,
  compliance, matching), `plan.py` (apply proposals), `server.py` (stdlib `http.server`),
  `publish.py` (encryption), `cli.py`.
- `web/` — Vite + React + TypeScript app. Leaflet + OpenStreetMap tiles for maps. A small chart
  library (builder's pick; follow the repo's dataviz guidance).
- `.claude/commands/` — `draft-plan.md`, `weekly-review.md`, `activity-note.md`.
- `data/` — gitignored. `public/` — only encrypted bundle, committed.
- `.github/workflows/pages.yml` — build `web/` and deploy with `public/data.enc`.
- Tests: `pytest` for Python, `vitest` for web logic.

### Data (files in `data/`)

- `settings.json` — athlete profile (max HR, resting HR, threshold paces/FTP if known, weekly hours
  available, unavailable days, pool access), home bases, ORS API key is **not** here (browser only).
- `activities/<id>.json` — id, source (garmin|file|strava), sport (swim|bike|run|strength|other),
  start (ISO, local tz), duration_s, moving_s, distance_m, elevation_gain_m, avg/max HR, avg
  pace/speed, avg power if present, laps (summary), `polyline` (simplified, ≤ ~500 points),
  computed `load`.
- `races.json` — list: id, name, date, location, distance label, priority A|B|C, url, notes.
  Seeded with "IRONMAN 70.3 Costa Navarino", priority A, date 2027-10-24 marked
  `date_confirmed: false` (2026 edition was 25 Oct; 2027 date not yet found).
- `plan.json` — goal race id (or null), phases [{name, start, end, focus}], sessions [{id, date,
  sport, type (easy|endurance|tempo|intervals|long|brick|technique|strength|rest), title,
  duration_min, distance_km?, intensity (1–5 or zone), description}].
- `proposals/<week>.json` — [{id, created, kind (add|remove|modify|replace_week|replace_plan),
  target session id?, payload, reason, status pending|accepted|rejected, decided_at}].
  `<week>` is ISO week, e.g. `2026-W48`.
- `reviews/<week>.md` — Claude's weekly review.
- `notes/<activity id>.md` — Claude's per-activity note.

### Deterministic analysis (`tri/metrics.py`, mirrored only where the UI needs it)

- **Load per activity:** HR-based TRIMP (Banister) when HR and settings max/rest HR exist; otherwise
  duration × sport/intensity factor. Exact constants are the builder's call; document them.
- **Fitness/fatigue/form:** CTL = 42-day EWMA of daily load, ATL = 7-day, TSB = CTL − ATL.
- **Matching:** an activity completes a planned session if same sport and same date (±1 day if
  unmatched). Session status: done (≥80% of planned duration), partial, missed (date passed),
  upcoming. Unmatched activities are "extra".
- **Compliance:** per week and sport, actual vs. planned duration.
- **On-track indicator:** green / amber / red from the last 2 completed weeks' overall compliance
  (≥85% / 65–85% / <65%) and whether TSB is below −30 (overreaching flag). Claude's review adds the
  nuance.
- `python -m tri summary --week 2026-W48` prints a compact JSON of the above for Claude commands, so
  Claude reads a summary, not hundreds of files.

### Claude Code commands

- `/draft-plan` — asks the athlete a few questions (hours/week, constraints, current level) if not in
  settings, reads races + last ~8 weeks summary, writes a `replace_plan` proposal: phases from now to
  the A race (or a rolling 4-week general-fitness block if none) with detailed sessions for the next
  2 weeks and weekly volume targets beyond.
- `/weekly-review` — runs `tri sync` (if credentials) and `tri summary` for the finished week,
  writes `reviews/<week>.md` (what went well, what slipped, on-track verdict, focus for next week),
  and writes proposals: a `replace_week` for next week's detailed sessions plus any `modify/remove`
  for later sessions.
- `/activity-note <id|latest>` — short coach note on one activity into `notes/`.
- Commands must only read Garmin/file-sourced data; activities with `source: strava` are excluded
  from what they read.

### App screens

- **Today / dashboard:** race countdowns (A race prominent), on-track light, this week's planned vs.
  done by sport, today's session, latest review excerpt, pending proposals badge.
- **Plan:** week-by-week calendar; sessions coloured by sport with status; phase band; pending
  proposals with diff-like "before → after" and Accept / Reject (local only); "Accept all".
- **Activities:** filterable list (sport, date); detail page with map of track, stats, laps, the
  matched planned session, Claude note if present.
- **Analysis:** weekly volume by sport (stacked), CTL/ATL/TSB line, compliance by week, reviews
  archive.
- **Races:** calendar/list with countdowns; add/edit/delete (local only); set A race.
- **Routes:** see below.
- **Settings:** athlete profile, home bases, ORS key (localStorage), sync button + last sync time
  (local only), data passphrase (Pages).

The app detects mode: `local` (served by `tri serve`, write API available) or `pages` (read-only,
loads `data.enc`). Write controls are hidden in pages mode.

### Routes

- **Start point:** saved home bases, place search (Nominatim), click on map, or "use my location".
- **Input:** sport (run | road bike | gravel/MTB), target distance, optional "explore" preference.
- **Generation:** OpenRouteService (free key, entered in Settings, stored in browser):
  1. Plain loops: ORS `round_trip` with 3 different seeds.
  2. Discovery loops: query Overpass for points of interest near the start (parks, waterfront,
     viewpoints, landmarks, historic sites; named cycle routes for bikes), pick 1–3 in different
     directions at a radius that fits the distance, route start → POIs → start with ORS
     directions, keep candidates within ±15% of target distance.
- **Output:** up to ~5 candidates on the map, each with distance, elevation gain, POIs passed; GPX
  download (to import into Garmin Connect → watch).
- **"Popular" honesty:** v1 cannot see Strava/Garmin/Komoot popularity. Discovery POIs are the
  proxy. Phase 2 (Strava backup configured): add Strava `segments/explore` for the area and route
  through popular segments. Strava segment data is not sent to Claude.
- Respect Nominatim/Overpass/OSM-tiles usage policies (debounce, identify app generically, cache).

### Privacy and publishing

- `data/`, `.env`, Garmin token dir, `.venv`, `node_modules` are gitignored before any data exists.
- `python -m tri publish` bundles the app-relevant data (activities with polylines, plan, proposals
  read-only, races, reviews, notes, settings minus secrets) into JSON, encrypts with AES-256-GCM,
  key from passphrase via PBKDF2-SHA256 (≥ 300k iterations, random salt), writes `public/data.enc`.
  The browser decrypts with WebCrypto. Passphrase comes from env var `TRI_PASSPHRASE` or a prompt;
  never stored in the repo. Browser may remember it in localStorage if the user ticks "remember".
- Optional privacy zone: trim the first/last ~300 m of tracks starting near a home base before
  publishing (on by default).

### Strava (backup)

Phase 2. `tri strava auth` (local OAuth with the user's own free Strava API app; secret in `.env`)
and `tri sync --source strava` writing `source: strava` activities, deduplicated against Garmin by
start time ± 2 min. Used only if Garmin sync breaks, and for route segments.

## Phasing

1. Foundation: repo hygiene (.gitignore), Python package, data model, file import, metrics, CLI.
2. Garmin sync adapter.
3. Web app: shell, activities, races, dashboard (local mode, local server).
4. Plan + proposals + Claude Code commands.
5. Analysis screen.
6. Routes.
7. Encrypted publish + GitHub Pages workflow.
8. (Later) Strava backup; paid Claude API option.

## Decided by the user

Garmin first, Strava backup; Claude Code (Pro) rather than the API; Claude drafts plan, weekly
proposals approved by athlete; race calendar with countdowns; routes for runs and rides from a
movable home base; local + GitHub Pages; no costs.

## Claude's calls (correct if wrong)

Weekly rhythm; A/B/C race priority; static app + local Python server; React/Vite/TS; Leaflet/OSM;
OpenRouteService + Overpass for routes; encryption for Pages because the repo is public; on-track
thresholds; TRIMP load model; Costa Navarino seeded as 2027-10-24 unconfirmed.

## Left to the builder

Chart library, styling, exact load constants, file/component structure inside `web/`, polyline
simplification method, how proposals render as diffs.

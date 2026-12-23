# tri_harder

A personal triathlon training app. It pulls your Garmin activities, keeps a training plan that
Claude drafts and reviews each week (you approve every change), tells you whether you're on track,
counts down to your races, and suggests run and ride loops from wherever you are.

Everything is free: it runs on your laptop, Claude runs through Claude Code on your Pro plan, and a
read-only copy can live on GitHub Pages.

## One-time setup

```bash
# Python 3.11+ (on this Mac: /usr/local/bin/python3.11)
/usr/local/bin/python3.11 -m venv .venv
.venv/bin/pip install --only-binary :all: cryptography   # prebuilt wheel (Intel Mac)
.venv/bin/pip install -e '.[dev]'

# Node 22 (installed to ~/.local/node; add this line to ~/.bash_profile)
export PATH="$HOME/.local/node/bin:$PATH"
cd web && npm install && npm run build && cd ..

.venv/bin/python -m tri seed          # adds IRONMAN 70.3 Costa Navarino as your A race
.venv/bin/python -m tri sync          # first Garmin login: asks email, password, MFA code
.venv/bin/python -m tri serve         # open http://localhost:8787
```

Then in the app's **Settings**, add your max/resting heart rate, your home bases and a free
[OpenRouteService](https://account.heigit.org) key (run by HeiGIT) (for routes).

Want to look around first? `TRI_DATA=demo-data .venv/bin/python scripts/make_demo.py` and
`TRI_DATA=demo-data .venv/bin/python -m tri serve` show the app with fake data.

## The weekly routine (Sunday evening, ~5 minutes)

1. Open Claude Code in this folder and run **`/weekly-review`**. You can add how the week felt,
   e.g. `/weekly-review left knee a bit sore, away Thursday`. It syncs Garmin, writes the review,
   and proposes next week's sessions.
2. `python -m tri serve` → **Plan** page → accept or reject each proposed change.

Other commands:

- **`/draft-plan`**: the first plan, or a fresh one (it asks a few questions the first time).
- **`/activity-note latest`**: a short coach note on one session.

## Commands

| Command | What it does |
| --- | --- |
| `python -m tri sync [--since YYYY-MM-DD]` | Pull activities from Garmin Connect (first run: 12 weeks) |
| `python -m tri import FILE...` | Import `.gpx` / `.fit` files (fallback if Garmin login breaks) |
| `python -m tri serve` | Run the app at http://localhost:8787 |
| `python -m tri summary [--week 2026-W48] [--weeks N]` | Compact JSON the Claude commands read |
| `python -m tri check` | Validate proposals written by Claude |
| `python -m tri publish` | Write the encrypted copy for GitHub Pages |
| `python -m tri seed` | Create the starter race list |

## Your phone / GitHub Pages (read-only)

The repo is public, so your data is **never committed in plain text**. `data/` is gitignored.

1. `python -m tri publish` asks for a passphrase and writes `public/data.enc` (AES-256 encrypted;
   GPS points within 300 m of your home bases are removed).
2. Commit `public/data.enc` and push to `main`.
3. Once only: GitHub → repo **Settings → Pages → Source: GitHub Actions**.
4. Open `https://<your-username>.github.io/tri_harder/` and enter the passphrase.

## How it fits together

- `tri/` (Python): Garmin sync (`garminconnect`, unofficial), file import, metrics (training load,
  fitness/fatigue/form, plan matching, on-track), proposals, the local server, encryption.
- `web/` (React + Vite): the app. It reads one bundle from the local server, or decrypts
  `data.enc` on Pages.
- `.claude/commands/`: the coach. Claude reads `tri summary` and writes proposals, reviews and
  notes into `data/`. It never edits the plan directly.

**On track** compares the last two finished weeks' completed training with the plan: 85% or more
is green, 65–85% amber, below that red. Form below −30 (fatigue far above fitness) flags
overreaching.

**Routes** use OpenRouteService for loops and OpenStreetMap (Overpass) for parks, water,
viewpoints and landmarks to route through. Strava/Garmin/Komoot popularity data isn't available
through public APIs. Download a route as GPX, then import it in Garmin Connect → Training →
Courses.

## Notes and limits

- Garmin has no official API for individuals. If `sync` stops working, export activities from
  Garmin Connect and use `tri import`.
- Strava is a planned backup source. Strava's API terms restrict sending its data to AI, so the
  Claude commands ignore any Strava-sourced activity.
- Run tests: `.venv/bin/pytest -q` and `cd web && npx vitest run`.

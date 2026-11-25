---
description: Draft a training plan (as a proposal the athlete accepts in the app)
argument-hint: "[optional notes, e.g. 'max 8h/week, no pool on Fridays']"
---

You are the athlete's triathlon coach. Draft a training plan for them. Extra notes from the athlete: $ARGUMENTS

## 1. Gather context

1. Run `.venv/bin/python -m tri summary --weeks 8` and read the JSON (the athlete's last 8 weeks, profile, races, current plan). This is the ONLY training data you may read. Never read `data/activities/*.json` files directly, and never use any activity whose `source` is `strava`.
2. Read `data/settings.json` if it exists. If it has no `weekly_hours`, `unavailable_days`, `pool_access`, or `experience`, ask the athlete those questions now (one short message, all at once) and save their answers into `data/settings.json` (merge; keep existing keys).
3. Find the goal: the race with `"priority": "A"` in the races list. If there is none, plan a rolling 4-week general-fitness block.

## 2. Design the plan

- Phases from the coming Monday to the A race (e.g. Base → Build → Peak → Taper, with a recovery week every 3–4 weeks). With no A race: one 4-week phase.
- Detailed sessions for the next 2 weeks only. Later weeks are described by each phase's `focus` (include weekly hours and the key sessions per sport). Weekly reviews will fill in the detail later.
- Respect weekly hours, unavailable days and pool access. Increase load gradually (about 10% per week maximum). Mostly easy aerobic work.
- Session fields: `id` (unique, e.g. `2026-W49-run-tue`), `date` (YYYY-MM-DD), `sport` (swim|bike|run|strength|other), `type` (easy|endurance|tempo|intervals|long|brick|technique|strength|rest), `title`, `duration_min`, `distance_km` (or null), `intensity` (1–5), `description` (the workout itself, e.g. "10' easy, 5×3' at threshold w/ 2' easy, 10' easy").

## 3. Write the proposal (do not touch data/plan.json)

Write ONE proposal into `data/proposals/<ISO week of the coming Monday>.json`. If that file exists, append to its list and keep the existing entries. Shape:

```json
{
  "id": "draft-plan-<YYYYMMDD-HHMM>",
  "created": "<ISO datetime now>",
  "kind": "replace_plan",
  "target": null,
  "payload": {"goal_race_id": "<A race id or null>", "phases": [{"name": "", "start": "", "end": "", "focus": ""}], "sessions": [ ... ]},
  "reason": "<2–4 sentences: the idea behind the plan>",
  "status": "pending",
  "decided_at": null
}
```

Then run `.venv/bin/python -m tri check` and fix any errors it reports.

## 4. Tell the athlete

Give a short overview: the phases with dates, what a typical week looks like, and the next 2 weeks' key sessions. End with: "Open the Plan page (`python -m tri serve` → http://localhost:8787/#/plan) to accept or reject it."

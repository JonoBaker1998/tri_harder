---
description: Short coach note on one activity
argument-hint: "<activity id> | latest"
---

Write a short coach note about one activity. Argument: $ARGUMENTS (an activity id such as `garmin-17123456789`, or `latest`).

1. Run `.venv/bin/python -m tri summary --weeks 2` and find the activity in the `activities` lists. For `latest`, take the most recent one by `start`. If it's not there, read `data/activities/<id>.json`, but only if its `source` is not `strava`. If the source is strava, stop and explain that Strava's terms don't allow sending its data to AI.
2. Compare it with the planned session it matched (`sessions` entries with that `activity_id`), the athlete's recent load, and the profile.
3. Write `data/notes/<activity id>.md`, at most 150 words: how it went compared with the plan, one thing that was good, one thing to try next time. Don't repeat stats the app already shows unless you're interpreting them.
4. Reply with the note.

# Supabase database

## Purpose
Keep the usage log and spending limits in hosted PostgreSQL (Supabase) instead of
a file on the booth computer, so they survive a change of computer and can be
shared by more than one backend.

## How it works
- Set `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` in `backend/.env`. With both set the
  backend uses `backend/server/ledgerSupabase.js`; with neither it keeps the SQLite file.
- The React app never talks to Supabase and holds no Supabase key. It calls the
  FastAPI backend as before.
- Table `public.attempts` has the same columns as the SQLite one: no photograph,
  URL or key, only IDs, template, outcome, task ID, times and a one-way fingerprint.
- Row level security is on with no policies, and the public (anon) key was checked
  to be refused. Only the backend's secret key can read or write.
- The limit checks run in the database function `reserve_attempt`, which takes a
  lock, so two requests at once cannot both take the last free slot. It applies the
  same order as before: visit, photo, daily, minute, concurrent.
- If Supabase cannot be reached, a new generation answers `unavailable` (503) and
  nothing paid is started. A failed update after a portrait is made is logged and
  does not stop delivery; the row stays as it was, which keeps the limits strict.

## Not covered
- Photographs are still not stored in Supabase: originals stay in memory and
  portraits are shared files for 60 minutes (see the storage discussion).
- The 31 rows already in `backend/data/usage.db` were not copied across.
- Each check is a call to Supabase (Frankfurt), adding a fraction of a second.

## Tested
179 backend tests with a fake Supabase, and a live check on the project: a
reservation, a refused second reservation in the same visit, a task update and a
resumable lookup. The test row was removed afterwards.

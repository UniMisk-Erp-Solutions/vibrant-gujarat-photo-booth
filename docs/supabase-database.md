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

## Permanent portrait archive (`backend/server/archive.js`)
- With Supabase set up, every **real** AI portrait is saved to the private Storage
  bucket `portraits` and described by a row in `public.portraits`, as soon as it is
  made and whether or not the visitor downloads it. Set-up SQL: `backend/supabase/portraits.sql`
  (run once in the Supabase SQL editor: bucket, table, row level security).
- The row holds: id, time, usage-log attempt id, request id, visit id, template,
  experience, people, provider (a check allows only `wavespeed`, so a sample can never be
  recorded), storage path, content type, size, and the QR link's token **hash** and expiry.
- If the image or its row cannot be saved the generation is reported failed (nothing is
  left to collect). The paid task keeps its ID, so trying again collects the same
  portrait free and saves it. An image whose row failed is removed (it was never archived).
- The visitor's original photograph is never written anywhere: memory only.
- Samples (mock provider) are never archived.
- Archived portraits are never deleted by the app. A QR link expiring only stops its
  token hash from matching (see [qr-download.md](qr-download.md)).
- **The archive is mandatory for paid generation.** With `PAID_GENERATION_ENABLED=true` and no
  `SUPABASE_URL`/`SUPABASE_SERVICE_KEY` the backend refuses to start. Before every paid request
  (and in `/api/health`) it checks that Supabase works: the bucket exists and is private and the
  `portraits` table can be read (trusted 15 s when good, 2 s when bad). If not, the request is
  refused with 503 before anything is reserved or sent to the AI, so no credit is spent, and the
  health answer says paid generation is off so the tablet shows "unavailable".
- Paid generation stays off by default (`PAID_GENERATION_ENABLED` false).
- No automatic bucket creation: run the SQL once. `/api/health` reports `archive: true` only when
  the archive works right now.

## Not covered
- The original photographs are not stored (by design).
- The 31 rows already in `backend/data/usage.db` were not copied across.
- Each check is a call to Supabase (Frankfurt), adding a fraction of a second.

## Tested
179 backend tests with a fake Supabase, and a live check on the project: a
reservation, a refused second reservation in the same visit, a task update and a
resumable lookup. The test row was removed afterwards.

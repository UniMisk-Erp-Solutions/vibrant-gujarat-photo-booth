# Booth backend as a Supabase Edge Function

The booth API runs as ONE Supabase Edge Function, `booth`, in project `eouhwcqcbrlzqjxqkssa`
(`https://eouhwcqcbrlzqjxqkssa.supabase.co/functions/v1/booth`). The website and the Android APK
share it and the same Supabase database. Render is not used. The Node backend in `backend/server/`
is kept as reference and still runs the older tests.

## Pieces
- `supabase/functions/booth/` portable ES modules (Web APIs only, so the same code runs in Deno and
  in vitest): `app.js` (routes), `supabase.js` (REST and Storage over fetch), `wavespeed.js`,
  `images.js`, `prompts.js` + generated `prompts.generated.js` (the 60 unchanged prompts), `qr.js`,
  `config.js`, `util.js`, `index.js` (`Deno.serve`).
- `node supabase/functions/booth/build.mjs` validates the 60 prompts and bundles to
  `supabase/functions/booth/dist/index.ts` (git-ignored). That file is pasted into the dashboard.
- `backend/supabase/edge.sql`: table `public.jobs` (RLS on, service role only). A function keeps no
  memory between calls, so job state lives here. `attempts` and `reserve_attempt` already existed.
- `public/d.html` (the QR download page; Edge Functions cannot serve HTML) is a static file on Vercel.
- `vercel.json` forwards `/api/*` and `/d/:token/photo.png` to the function and `/d/:token` to `/d.html`,
  so the app and the API share one origin (no CORS; `VITE_API_BASE_URL` stays empty).

## How a portrait is made
`POST /api/generations` validates, prepares the photo (metadata stripped, EXIF
rotation refused), refuses unless the archive works, reserves a usage-log row, stores a `jobs` row
and submits to WaveSpeed (Seedream 5.5 Edit, 1k, 2:3, PNG, one image). `GET /api/generations/:id`
polls WaveSpeed once per call; when complete it claims the job, downloads the PNG, checks it,
saves it to the private bucket and `portraits`, and only then reports success. A failed save fails
the job and a retry collects the same paid task free. Timeout 150 s.
QR link token = HMAC of the portrait id; only its hash is stored; 60 minute expiry; the archive is
never deleted.

## Settings
There is NO device pairing: every device (website, APK) may use the booth. Function: JWT
verification OFF. Env set: `PUBLIC_BASE_URL`, `PAID_GENERATION_ENABLED=false`. Still to be entered
by the owner: `WAVESPEED_API_KEY`. Supabase injects the URL and service key (the service key also
signs the QR link tokens). With no pairing the protection of the money is the paid switch and the
spending limits (per visit, per photo, per minute, per day, at once).

## Known limits
- No server-side face detection (the kiosk's check before the photo remains).
- The photo goes to WaveSpeed as an unchanged PNG/JPEG data URI; not yet tried with the real service.
- Tests: `backend/server/tests/edge.test.js` with fakes; no network, no paid calls.

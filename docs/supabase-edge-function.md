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
- `public/pair.html` (staff pairing page) and `public/d.html` (the QR download page; Edge Functions
  cannot serve HTML) are static files on Vercel.
- `vercel.json` forwards `/api/*` and `/d/:token/photo.png` to the function and `/d/:token` to `/d.html`,
  so the app, the API and the cookie share one origin (no CORS; `VITE_API_BASE_URL` stays empty).

## How a portrait is made
`POST /api/generations` checks pairing, validates, prepares the photo (metadata stripped, EXIF
rotation refused), refuses unless the archive works, reserves a usage-log row, stores a `jobs` row
and submits to WaveSpeed (Seedream 5.5 Edit, 1k, 2:3, PNG, one image). `GET /api/generations/:id`
polls WaveSpeed once per call; when complete it claims the job, downloads the PNG, checks it,
saves it to the private bucket and `portraits`, and only then reports success. A failed save fails
the job and a retry collects the same paid task free. Timeout 150 s.
QR link token = HMAC of the portrait id; only its hash is stored; 60 minute expiry; the archive is
never deleted.

## Settings
Function: JWT verification OFF (the booth checks its own pairing cookie). Env set:
`PUBLIC_BASE_URL`, `PAID_GENERATION_ENABLED=false`. Still to be entered by the owner:
`WAVESPEED_API_KEY`, `KIOSK_TOKEN` (32+ characters, the pairing code). Supabase injects the URL and
service key.

## Known limits
- No server-side face detection (the kiosk's check before the photo remains).
- The photo goes to WaveSpeed as an unchanged PNG/JPEG data URI; not yet tried with the real service.
- Tests: `backend/server/tests/edge.test.js` with fakes; no network, no paid calls.

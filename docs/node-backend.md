# Node.js backend

## Purpose
The booth backend now runs on Node.js and Express instead of Python and FastAPI.
It does the same job with the same rules; the React app is unchanged.

## Where it is
`backend/server/` (the Python version in `backend/app/` is no longer started and
can be removed once you are happy). Settings still come from `backend/.env`, with
the same variable names, so nothing in that file changes.

| File | Job |
| ---- | --- |
| `app.js` | The API: health, pairing, generations, image, QR link, discard |
| `jobs.js` | One job per photo, duplicate protection, timeouts, the paid-task rules |
| `ledger.js`, `ledgerSupabase.js` | Usage log and spending limits: SQLite (`node:sqlite`) or Supabase |
| `wavespeed.js` | The WaveSpeed client, fixed to Seedream 5.5 Edit, 1k, 2:3, PNG, one image |
| `images.js`, `faces.js` | Photo clean-up (sharp) and the face check (OpenCV.js, same Haar detectors) |
| `variations.js`, `prompts.js` | The 60 prompt files, checked at start-up |
| `shares.js`, `download.js`, `shareServer.js` | QR download links and pages |
| `index.js`, `runLocal.js`, `checkAi.js` | `npm run api`, `npm run booth`, `npm run check-ai` |

## Commands
`npm run dev` still starts the site and the backend together. `npm run api` starts
only the API (port 8000), `npm run booth` the API plus the download pages on the
network, `npm run downloads` the download pages alone, `npm run check-ai` the free
readiness check. Set up with `npm install`; there is no Python or virtual
environment any more.

## What stayed the same
- Every route, status code, error code and header, so the frontend needs no change.
- Pairing cookie (`HttpOnly`, `Secure`, `SameSite=Strict`, 90 days), the host check,
  upload limits, one paid portrait per visit, the spending limits and the rule that
  a request that may have been accepted is never sent again.
- The key stays in `backend/.env`; secrets are never logged or returned.

## Refusing a big upload
A request refused before its photo was read (not paired, bad headers) now reads and discards the rest of the
upload (up to the upload limit) before answering. Without that, a proxy or hosting rewrite still sending the photo
saw a reset connection and showed "bad gateway", so the tablet said "booth not reachable" instead of the real reason.
Covered by `backend/server/tests/refusal.test.js`.

## What differs
- Photo resizing and the mock portrait use sharp rather than Pillow, so pixels can
  differ slightly. The face check uses the same detectors, but on a busy picture
  with no face the two can disagree; real faces and empty rooms agree.
- The QR code is a base64 SVG image.

## Tested
63 backend tests (`npx vitest run backend/server`) with a fake WaveSpeed and a fake
Supabase, plus a live run with mock AI that wrote and removed a row in Supabase.
No paid generation was made.

# QR download

## Purpose
Let visitors take their portrait home: scan a code, open the photo on their own
phone, download the original PNG.

## How it works
1. "Download via QR" calls `POST /api/generations/{id}/link`.
2. The backend saves the PNG under `backend/data/shares/`, named by a hash of a
   new random token, and returns the address, a QR code and the time left.
3. The phone opens `PUBLIC_BASE_URL/d/<token>`: the photo and a download button,
   in the language chosen on the kiosk.
4. After `DOWNLOAD_TTL_MINUTES` (60) the page says the link has expired and the
   file is deleted (checked every minute and on every new link).

**With the Supabase archive** (see [supabase-database.md](supabase-database.md)) the link points at the
permanent copy instead: the backend stores only the SHA-256 of the token and its expiry on the
portrait's row, and streams the image from the private bucket (no Supabase address or key ever
reaches the phone). When the 60 minutes pass the link answers "expired" but the archived portrait
and its row are untouched; asking for a link again makes a new one. If the archive cannot be asked
the page says to try again (503) instead of "expired". Samples still use the temporary files above.

The link keeps working after the visit ends and after a backend restart. Each
portrait has its own token; asking again for the same one returns the same link.
No file path, name or visitor detail is in the address or the page, and tokens are
removed from access logs.

## Files
`backend/app/shares.py`, `download.py`, `share_server.py`, `backend/run_local.py`,
`src/pages/DownloadPage.jsx`, `src/services/downloadLink.js`.

## Configuration (required)
Without `PUBLIC_BASE_URL` the screen says QR download is not set up; no code and no
placeholder is shown.

**Test on a phone on the same Wi-Fi**
1. Run `npm run booth` (instead of `npm run api`). It starts the booth API and the
   download pages, and makes links with this computer's network address. Nothing
   needs to be added to `backend/.env`; an address already set there is used.
2. Allow Python through Windows Firewall if asked.
3. `npm run dev` on its own does the same, starting `run_local.py` when no backend
   is running.

The download server has only the download pages: no generation, no key. Over
plain `http` anyone on that network could observe the traffic, so use it for
testing only.

**Event use** needs public HTTPS hosting, so phones on mobile data can open the
link: a domain name and a certificate, either a public server or a tunnel in front
of the booth computer that forwards **only** `/d/`. Set
`PUBLIC_BASE_URL=https://...` to that address. See
[tablet access](tablet-access.md).

## Why no code appeared (12 December 2026)
`PUBLIC_BASE_URL` was empty and no download server was running: `npm run dev` and
`npm run api` started only the API. The link request returned `503
not_configured` and the screen said QR download was not set up. Running the app on
`localhost` was not the cause: the link address comes from `PUBLIC_BASE_URL`, not
from the app's address.

## Not available
In the on-tablet demo (`VITE_AI_MODE=mock`) there is no backend, so there is no
link. Demo results from the backend get a link marked "Demo sample".

## Tested
Backend tests (original bytes, expiry and deletion, separate links, pairing) and a
Chrome journey in which the code was decoded from a screenshot and the link fetched
over the computer's network address, including a real AI portrait: the download
was byte-identical to the generated PNG. Not yet tried with a physical phone.

# AI generation backend (WaveSpeedAI)

## Purpose
A Python FastAPI service that turns the visitor's photo into a themed portrait
with `bytedance/seedream-v5.5/edit`, keeping the API key and prompts off the
tablet.

**Status:** one approved real generation succeeded on 12 December 2026. Paid
generation is off.

## Run
```
python -m venv backend/.venv
backend/.venv/Scripts/python -m pip install -r backend/requirements-dev.txt
backend/.venv/Scripts/python -m uvicorn app.main:create_app --factory --app-dir backend --host 127.0.0.1 --port 8000
```
Or `npm run api`. `npm run dev` starts it by itself if it is not running
([booth connection](booth-connection.md)).
Vite forwards `/api` to port 8000. Run **one** server process: jobs are held in
its memory.

## Files
| File | Role |
| ---- | ---- |
| `backend/app/main.py` | HTTP endpoints and request validation |
| `backend/app/jobs.py` | Runs, deduplicates and expires generations |
| `backend/app/wavespeed.py` | WaveSpeed submit, poll, download |
| `backend/app/ledger.py` | SQLite usage log and spending limits |
| `backend/app/images.py` | Photo checks, resizing, metadata removal, output check |
| `backend/app/output.py` | The fixed output: 1K, 2:3, PNG, one image |
| `backend/app/prompts.py` | One fixed prompt per template ID |
| `backend/app/config.py` | Settings from `backend/.env` |
| `backend/app/auth.py` | Tablet pairing |
| `backend/app/shares.py`, `download.py`, `share_server.py` | [QR download](qr-download.md) |
| `backend/app/logs.py` | Keeps private addresses out of access logs |

## API
| Method and path | Result |
| --------------- | ------ |
| `POST /api/generations` | Body: PNG or JPEG. Headers `X-Template-Id`, `X-Request-Id`, `X-Session-Id` (required when paid), `X-People-Count` (optional, 1 to 8, see [people-count.md](people-count.md)). Returns `{id, status, error, placeholder, template}` |
| `GET /api/generations/{id}` | Status: `processing`, `succeeded`, `failed` |
| `GET /api/generations/{id}/image` | The portrait, `no-store` |
| `DELETE /api/generations/{id}` | Forgets the image |
| `GET /api/health` | Provider, paid generation, this device paired, downloads set up |
| `POST /api/generations/{id}/link` | A temporary download address and QR code |
| `GET /d/{token}` | The visitor's download page |
| `GET`, `POST /api/pair` | Staff page that pairs a tablet |

The generation endpoints answer 401 to an unpaired device when a pairing code is
needed. See [tablet access](tablet-access.md).

## Modes
| `AI_PROVIDER` | `PAID_GENERATION_ENABLED` | Behaviour |
| ------------- | ------------------------- | --------- |
| `mock` (tests and development) | any | Tinted copy of the photo, no network, labelled as demo |
| `wavespeed` (default) | `false` (default) | Refused with `unavailable` |
| `wavespeed` | `true`, key and `KIOSK_TOKEN` set | Paid generation, for paired devices |

## Request sent to WaveSpeed
One photo as a Base64 data URI, the template's prompt, `resolution: "1k"`,
`aspect_ratio: "2:3"`, `output_format: "png"`. Only the first output is used.
The documentation lists no output-count setting.

## Fixed output: 1K, 2:3, PNG
- The values are constants in `output.py`, not settings. No environment variable,
  header or query from the kiosk can change them.
- Just before a submit, the request is checked again: a different resolution,
  ratio or format, an extra field or a second photo stops it unsent.
- A returned file must be a PNG, 2:3, with a long edge of at most 1280 px and at
  most 1.1 million pixels. Otherwise it is not shown, and that photo is not
  bought again for 24 hours.
- Nothing is upscaled. The photo sent in is only ever made smaller (2048 px at
  most); the portrait is passed on exactly as received.
- Mock results are also 2:3 PNGs, at most 836 x 1254, cropped from the centre of
  the photo.

## Cost protection
- A submit is **never retried automatically**.
- **One paid generation per visit.** A second photo or template in the same visit
  gets the first portrait; once the server has forgotten it, the answer is `used`.
  A request that cannot have been charged (not sent, or refused with a 4xx) does
  not count. Reloading the app starts a new visit; the daily limit still applies.
- A timeout before WaveSpeed returned a task ID blocks that photo, as it may have
  been charged.
- The same photo and template return the existing job.
- A task already submitted is collected again (for an hour) instead of bought
  again, including after a restart or a kiosk timeout.
- If WaveSpeed does not answer a submit, that photo is blocked for 24 hours,
  because the request may have been charged.
- Defaults: 20 paid attempts per 24 hours, 4 per minute, 2 at once, 2 per photo.
  The daily count survives restarts.

## Privacy and security
- Photos and results stay in memory; results expire after 10 minutes or when the
  visit ends. The one exception is a portrait with a download link, kept on disk
  until the link expires.
- Photos are resized to at most 2048 px and stripped of metadata before sending.
- Logs and `backend/data/usage.db` hold no photo, URL or key. Job IDs are
  redacted from access logs.
- The server listens on this computer only, checks the Host header, and needs
  custom headers so other web pages cannot start a generation.
- The development and preview servers refuse `/api` to other devices, and paid
  generation needs a paired device. See [tablet access](tablet-access.md).
- WaveSpeed documents that it keeps uploads and outputs for up to 7 days. This
  app does not delete them there.

## Key and model check (12 December 2026)
Two read-only requests, neither of which starts a generation:
- `GET /api/v3/balance` accepted the key.
- `GET /api/v3/models` lists `bytedance/seedream-v5.5/edit`. Its schema allows
  `resolution` `1k` and `aspect_ratio` `2:3`, and has no output-count setting.

## First real test (12 December 2026)
One generation, `kingOfGir`, run through the backend pipeline with 1K and PNG
set for this test only. Both became the fixed output afterwards.

| Measure | Result |
| ------- | ------ |
| Submits / outputs | 1 / 1 |
| Input sent | 451 x 680 |
| Output | 836 x 1254 PNG (2:3), 1.5 MB |
| Time | 19.2 s inference, 23.6 s from submit to completion |
| Cost | $0.0266 |

The Base64 data URI was accepted. Likeness was judged by eye on one photo only.
The result is kept in `backend/data/test-results/`, which Git ignores.

## Check real AI without spending
`npm run check-ai` (`backend/check_ai.py`) reports the provider, the paid switch,
the pairing code, the 10 prompts and the fixed output, and asks WaveSpeed for the
balance and model list. It starts no generation and never prints the key.
While the booth runs, `/api/health` should show `"provider":"wavespeed"` and
`"paid_generation":true`.

## Enabling paid generation
Set `AI_PROVIDER=wavespeed`, `PAID_GENERATION_ENABLED=true` and a `KIOSK_TOKEN` in
`backend/.env`, choose a `DAILY_GENERATION_LIMIT`, restart the backend, and pair
the tablet or browser at `/api/pair`.

Still unconfirmed: likeness across different people, lighting and templates.

## Tests
```
backend/.venv/Scripts/python -m pytest backend/tests
npm test
```

## Templates and prompts
`backend/app/prompts.py` holds one wildlife scene for each of the 10 templates
([list](wildlife-templates.md)), between a shared identity and clothing block and a
shared block of animal, photography, output and "avoid" rules. A test sends all 10
through the backend and checks each gets its own prompt, the captured photo and
`1k` / `2:3` / `png`. How well the real model follows them, and how close the
likeness is, can only be judged from paid test portraits. Both real tests below
used the earlier prompts.

## Second real test (12 December 2026)
One generation, `rannRoyalty`, from a photo taken in the app, with the fixed output
and the current prompt.

| Measure | Result |
| ------- | ------ |
| Submits / outputs | 1 / 1 |
| Output | 836 x 1254 PNG, 1.3 MB |
| Time | 22.7 s inference, 28.5 s from submit to completion |
| Cost | $0.0266 |

Seen in the result: a photorealistic Rann sunset scene with an embroidered navy
kurta, natural hands, no text or watermark. The outfit is restrained rather than
royal, and the model made up the body below the chest, which the photo did not show.
Paid generation was switched off afterwards. The image is in
`backend/data/test-results/`, which Git ignores.

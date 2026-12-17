# Connecting the app to the booth computer

## Purpose
The app needs the Python backend for every portrait. This covers starting it,
checking it, and what each failure looks like.

## The bug (12 December 2026)
Processing failed with "Something went wrong" under the notice "Booth computer not
reachable". Only `npm run dev` was running: it forwards `/api` to port 8000,
nothing was listening there, and every request returned `502 Bad Gateway`. The app
had recently started needing the backend by default, and the processing screen did
not tell failures apart.

## Starting
- `npm run dev` starts the backend and the QR download pages when nothing answers
  on port 8000, using `backend/.env` (`dev/startBackend.js`, which runs
  `backend/run_local.py`). Its log appears in the same terminal. It
  stays off for tests, the demo (`VITE_AI_MODE=mock`) and `BOOTH_BACKEND=off`.
- The download pages listen on port 8001 of the local network. `npm run api`
  starts the backend without them.
- `npm run preview` and a deployed kiosk do not start it; run it as a service.
- Python must be set up once: [AI generation backend](ai-generation-backend.md).

Check it: open `http://localhost:5173/api/health`.

## Messages on the processing screen
| Situation | How it is recognised | Visitor sees |
| --------- | -------------------- | ------------ |
| Backend unavailable | No connection, or 502/503 with no code | Booth computer is not reachable |
| Tablet not paired | 401 | Tablet is not paired |
| AI provider failed | A paid job ends `failed` | The AI service could not create your portrait |
| Timeout | Job error `timeout`, 504, or 180 s on the tablet | This is taking too long |
| AI switched off | 503 `unavailable` | AI portraits are not available |
| Limit reached | 429 `limit` or `used` | Limit, or portrait already made |
| Anything else | | Something went wrong |

"Try Again" repeats the request with the same ID, so it does not pay twice.

The backend gives up after 150 s and the tablet after 180 s, so the backend's
answer arrives first. "Try Again" picks up the same job.

## Pairing
Mock AI needs no pairing unless `KIOSK_TOKEN` is set. Real AI always does: add a
`KIOSK_TOKEN` of at least 32 characters to `backend/.env`, restart, and enter it
once at `/api/pair` on the tablet.

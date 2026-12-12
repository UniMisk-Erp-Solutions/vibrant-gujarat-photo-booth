# AI processing screen and service

## Purpose
The waiting screen and the single service the screens use for the portrait.

## Flow
`ProcessingPage` → `useTransformation` → `transformService.transformPhoto()` →
either `mockTransform.js` or `aiClient.js`, chosen at build time by
`VITE_AI_MODE`.

| Mode | Behaviour |
| ---- | --------- |
| `mock` (default, fallback) | After 13 s returns a tinted, framed copy made on the tablet. Nothing is sent. |
| `api` | Sends the photo and template ID to the [backend](ai-generation-backend.md) and polls every 2 s. |

Both modes return a 2:3 PNG of at most 836 x 1254, never upscaled
(`services/outputFormat.js`). In `api` mode a result that is not a PNG is
rejected.

There is no automatic switch to mock when the backend fails: the visitor sees an
error. To fall back, set `VITE_AI_MODE=mock` and rebuild.

## Behaviour
- Five status messages every 2.5 s; they are not measured progress.
- The inactivity timeout is held while a request runs.
- Leaving the screen stops the waiting. A generation already started continues on
  the server and is picked up again with the same request ID.
- The kiosk gives up after 90 s.
- Errors: `failed`, `timeout`, `unavailable`, `limit`, with "Try Again" and
  "Back to My Photo". An unpaired device gets `unavailable`
  ([tablet access](tablet-access.md)).
- When the visit ends the server is asked to delete the result.

## Settings
`eventConfig.processing`: `mockDelayMs`, `mockFailure`, `timeoutMs`,
`messageIntervalMs`.

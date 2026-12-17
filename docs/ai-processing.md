# AI processing screen and service

## Purpose
The waiting screen and the single service the screens use for the portrait.

## Flow
`ProcessingPage` → `useTransformation` → `transformService.transformPhoto()` →
either `mockTransform.js` or `aiClient.js`, chosen at build time by
`VITE_AI_MODE`.

| `VITE_AI_MODE` | Backend | Visitor sees |
| -------------- | ------- | ------------ |
| `api` (default) | `wavespeed`, paid on | A real AI portrait |
| `api` | `mock` | A sample, labelled as demo on every screen |
| `api` | paid off, unreachable or unpaired | A notice from the first screen, and an error instead of a result |
| `mock` (`npm run dev` only) | not used | A sample made on the tablet, labelled as demo |

Real AI is the default at every level: the frontend uses `api`, a production build
ignores `VITE_AI_MODE=mock`, and the backend provider is `wavespeed` unless
`AI_PROVIDER=mock` is set on purpose (tests and development). So a demo label can
only appear when someone has asked for a mock.

There is never an automatic switch to a sample when real AI fails. A result counts
as an AI portrait only when the backend says `placeholder: false`.

`services/boothStatus.js` reads `/api/health` on each screen change and every 30 s;
the notice sits above the language selector. In demo mode the privacy text says the
photo goes to no AI provider. Both modes return a 2:3 PNG of at most 836 x 1254,
never upscaled.

## Behaviour
- Five status messages every 2.5 s; they are not measured progress.
- The inactivity timeout is held while a request runs.
- Leaving the screen stops the waiting. A generation already started continues on
  the server and is picked up again with the same request ID.
- The kiosk gives up after 90 s.
- Errors: `failed`, `timeout`, `offline`, `unpaired`, `provider`,
  `unavailable`, `limit`, `used`, with "Try Again" and
  "Back to My Photo". An unpaired device gets `unavailable`
  ([tablet access](tablet-access.md)).
- When the visit ends the server is asked to delete the result.

## Settings
`eventConfig.processing`: `mockDelayMs`, `mockFailure`, `timeoutMs`,
`messageIntervalMs`.

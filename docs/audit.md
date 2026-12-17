# Application audit (12 December 2026)

## Purpose
Record what was incomplete or broken, why, and what was done. Deployment work was
paused for this. No paid AI request was made.

## Why the result said "Sample result" and the photo looked unchanged
No AI request was made at all: the app defaulted to an on-tablet sample
(`VITE_AI_MODE` unset), the backend was set to its mock provider, and paid
generation was off. The sample is the visitor's own photo, cropped, tinted and
framed. The template ID did reach the server prompt when the backend was used.

## Findings

| # | Area | Problem | Fix |
| - | ---- | ------- | --- |
| 1 | AI | The sample on the tablet was the silent default | The backend is the default; a demo must be asked for. |
| 2 | AI | Demo and real results were hard to tell apart | A notice on every screen, and samples titled and labelled as demo. |
| 3 | Privacy | The notice named an AI provider even in demo mode | Separate demo wording. |
| 4 | Cost | A visitor could generate again by retaking or changing template | One paid portrait per visit, enforced by the backend. |
| 5 | Cost | A timeout while submitting was treated as resumable | Recorded as possibly charged; the photo is blocked. |
| 6 | QR | An empty placeholder | Temporary links and a real QR code ([QR download](qr-download.md)). |
| 7 | Print | Not built | [Printing](printing.md). |
| 8 | Print | The preview's border did not match the sheet | Preview now matches. |
| 9 | Camera | The preview showed a portrait crop, but the whole wide frame was saved | Saved photo matches the preview ([camera](camera-capture.md)). |
| 10 | Layout | The background ornament covered the text on the generation error screen | Ornament hidden on the error screen. |
| 11 | Journey | "Try Again" was offered when the visit had already had its portrait | Not offered in that case. |
| 12 | Layout | On a short screen the QR screen's buttons did not fit | The small photo is hidden there. |
| 13 | Connection | `npm run dev` alone left the app without a backend | It starts the backend ([booth connection](booth-connection.md)). |
| 14 | Errors | Backend down, unpaired and provider failures all said "Something went wrong" | Each has its own message. |
| 15 | QR | No code appeared with `npm run dev`: no download address or server | The dev server starts both ([QR download](qr-download.md)). |

## Checked and already correct
- The selected template ID is sent as `X-Template-Id`; prompts stay on the server.
- WaveSpeed requests are fixed at 1K, 2:3, PNG, one output.
- The API key is read only from `backend/.env`.
- English, Gujarati and Hindi have the same set of texts.

## How it was checked
Backend and frontend tests, a production build, and a Chrome journey with a fake
camera and a fake AI provider. A real AI result, a physical phone, a printer and an
Android tablet were not part of this check.

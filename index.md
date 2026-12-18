# Documentation index

Full explanations are in [detailed_index.md](detailed_index.md).

- [CLAUDE.md](CLAUDE.md): project rules, including the mandatory documentation protocol.
- [README.md](README.md): how to run, build and configure the kiosk.
- [App foundation](docs/app-foundation.md): stack, navigation, layout, design tokens and the visitor journey.
- [Welcome screen](docs/welcome-screen.md): the photo slideshow attract screen and its photo credits.
- [Template selection and preview](docs/template-selection.md): the twenty wildlife experiences, the scrollable grid and the preview screen.
- [Wildlife templates](docs/wildlife-templates.md): the twenty animal photoshoots (templates 11-20 added 16 December 2026), their IDs, prompts and real animal photographs.
- [Gujarat photograph audit](docs/gujarat-photo-audit.md): proposed Gujarat-origin replacements for the photographs of templates 11-20, with source, place and licence (proposals only; open the [HTML version](docs/gujarat-photo-audit.html) to see the images).
- [Number of people](docs/people-count.md): the 1 to 8 list on the template preview, and how the chosen number reaches the AI prompt.
- [Couples, families and groups](docs/multi-person.md): how every template keeps everyone in the photo, the camera crop that can cut people off and what is still unproven.
- [Localization](docs/localization.md): English, Gujarati and Hindi text.
- [Smooth performance](docs/smooth-performance.md): gallery thumbnails, no masks on moving content and a transform-only photo reveal, so weak tablets do not lag.
- [Camera capture](docs/camera-capture.md): front camera, countdown, automatic capture, error handling, and the photo going straight to the AI (no review step).
- [Inactivity timeout](docs/inactivity-timeout.md): the 60-second reset and clearing of visitor data.
- [AI processing screen and service](docs/ai-processing.md): the waiting screen, real AI as the default and the development-only mock.
- [AI generation backend](docs/ai-generation-backend.md): the FastAPI service for WaveSpeedAI, its fixed 1K PNG output, spending limits, the free readiness check and the results of the first real generation.
- [Prompt redesign proposal](docs/prompt-redesign-proposal.md): an earlier proposal, replaced by the wildlife templates.
- [Tablet access](docs/tablet-access.md): pairing, local-only protection and the planned HTTPS setup for the event tablet.
- [Visitor privacy notice](docs/privacy-notice.md): the on-screen notice that photos go to an external AI provider.
- [Result, QR download and print](docs/result-delivery.md): the final photo screen, one portrait per visit and image size.
- [QR download](docs/qr-download.md): temporary links, the phone download page, one-command local testing (`npm run booth`) and the hosting still needed.
- [Printing](docs/printing.md): the 4 x 6 inch print workflow and the hardware it needs.
- [Booth connection](docs/booth-connection.md): how the backend and QR download pages are started, checked and paired, and what each failure message means.
- [Application audit](docs/audit.md): the bugs and gaps found on 12 December 2026 and their causes.
- [Installable app (PWA)](docs/pwa.md): manifest, offline caching, updates and Android installation.
- [Source control and deployment](docs/deployment.md): GitHub repository and the pending Vercel deployment.
- [Photo credits](src/assets/images/CREDITS.md): authors and licences of the photographs.
- [docs/poster-upscale-10000px.md](docs/poster-upscale-10000px.md) - Nal Sarovar posters upscaled to 10,000 px height (PNG, in `exports/`).
- [Supabase database](docs/supabase-database.md): the usage log, spending limits and the permanent private portrait archive (Storage bucket + `portraits` table) in hosted Supabase; the React app never touches it. Also `render.yaml` for hosting the API.
- [Node.js backend](docs/node-backend.md): the booth API now runs on Node.js and Express with the same routes and rules; the React app is unchanged.
- [Flutter kiosk app](docs/flutter-kiosk-app.md): an Android app in `kiosk_app/` that opens the live Vercel booth full screen, camera allowed, nothing else.
- [Face check on the camera screen](docs/face-check-camera.md): the photo is taken only while a face is visible; with no face the countdown waits and an error shows.
- [Supabase Edge Function backend](docs/supabase-edge-function.md): the booth API as one Supabase Edge Function (`supabase/functions/booth/`), a `jobs` table, static pair/download pages and `vercel.json` forwarding; replaces Render.

# Detailed documentation index

The short version is in [index.md](index.md).

## [CLAUDE.md](CLAUDE.md)
**Covers:** standing project rules.
**How it works:** Claude Code reads this file at the start of a session in this
folder. It requires a feature document and updates to both indexes after every
change.
**Purpose:** keep documentation current without reminders.
**Interacts with:** every file under `docs/`, `index.md` and this file.

## [README.md](README.md)
**Covers:** running and building the app, folder layout, visitor journey and
notes for later phases.
**Purpose:** the first file for a new developer.
**Interacts with:** summarises what the files under `docs/` explain separately.

## [App foundation](docs/app-foundation.md)
**Covers:** stack, entry point, state-based navigation, shared layout, design
tokens, full screen and run commands.
**How it works:** `App.jsx` renders one screen from the state held in
`useKioskNavigation`; there are no URLs.
**Purpose:** one predictable structure for a single-visitor kiosk.
**Interacts with:** every screen; it passes the template, photo and result
between them.

## [Welcome screen](docs/welcome-screen.md)
**Covers:** the slideshow, start button, entrance animation and licences.
**How it works:** three photographs cross-fade every 7 seconds; starting requests
full screen and opens template selection.
**Purpose:** attract visitors and begin a visit.
**Interacts with:** localization, the inactivity timeout (which returns here) and
the PWA updater (which applies new versions only while this screen is idle).

## [Template selection and preview](docs/template-selection.md)
**Covers:** template data, the scrollable grid, preview, licensed photographs and
how to add real photos.
**How it works:** the visitor scrolls the two-column grid and taps a card; its
index is kept in navigation state.
**Purpose:** choose the theme for the portrait.
**Interacts with:** localization for names, the camera (photo is tagged with the
template id) and AI processing (receives that id).

## [Localization](docs/localization.md)
**Covers:** message files, lookup and fallback, the language selector and adding
text.
**How it works:** components call `t('section.key')` from a React context.
**Purpose:** serve English, Gujarati and Hindi visitors.
**Interacts with:** every screen; the end of a visit restores English.

## [Camera capture](docs/camera-capture.md)
(Updated: the "use this photo / retake" review screen was removed; the captured photo goes directly to processing, and the back buttons were adjusted.)
**Covers:** permission, countdown, capture, review, retake, errors, settings and
privacy.
**How it works:** `getUserMedia` stream, 5-second countdown, one PNG frame held
in memory.
**Purpose:** take the source photo without the visitor touching the screen.
**Interacts with:** session holds, the session resource cleanup and AI
processing, which receives the photo.

## [Inactivity timeout](docs/inactivity-timeout.md)
**Covers:** the 60-second limit, visible countdown, holds and data cleanup.
**How it works:** a clock-based timer reset by any touch; on expiry `finish()`
clears the visit and returns to the welcome screen.
**Purpose:** protect one visitor's data from the next.
**Interacts with:** camera and processing (which suspend it), Finish (same
cleanup) and every feature that registers session resources.

## [AI processing screen and service](docs/ai-processing.md)
**Covers:** the waiting screen, real and demo modes, booth notices, the output shape, errors,
cancellation and timeout.
**How it works:** screens call `transformPhoto()`, which uses the on-tablet mock
or the backend client, as set by `VITE_AI_MODE`. Real AI is the default; the mock
works only in development and is always labelled.
**Purpose:** keep the screens independent of where the portrait is made.
**Interacts with:** the camera photo, the result screen, the inactivity hold,
session cleanup and the AI generation backend.

## [Wildlife templates](docs/wildlife-templates.md)
**Covers:** the twenty wildlife experiences (the original ten plus wolf, hyena,
nilgai, four-horned antelope, pangolin, jungle cat, jackal, skimmer, Dalmatian
pelican and sarus crane), the ID-to-prompt map, how prompts are assembled, the
animal photographs and where each was taken, checks and limits.
**How it works:** a template ID chosen on screen selects the prompt with the same
ID on the backend.
**Purpose:** Gujarat wildlife photoshoot portraits.
**Interacts with:** template selection, localization and the AI generation backend.

## [Face check](docs/face-check.md)
**Covers:** the server-side check that a photograph shows a face, the `no_face` answer, the `noFace` message in three languages, the `REQUIRE_FACE` setting, limits and tests.
**How it works:** `backend/app/faces.py` runs two OpenCV frontal-face detectors on the prepared photo before the usage limits and WaveSpeed; with none found the server answers 422 `no_face`, so nothing is paid for, and the processing screen shows an error with only a way back to retake.
**Purpose:** stop an empty camera view from producing a portrait of an invented stranger.
**Interacts with:** the generation endpoint in `backend/app/main.py`, `src/services/aiClient.js`, the processing page, the localization files and the backend tests.

## [Gujarat photograph audit](docs/gujarat-photo-audit.md)
**Covers:** an audit of the ten photographs added for templates 11-20 (where each was taken, its licence, whether it is wild) and proposed Gujarat replacements, with a pictured HTML copy (`docs/gujarat-photo-audit.html`).
**How it works:** each file's Wikimedia Commons description, categories, GPS and camera data were read to decide its origin; nothing was downloaded or replaced. It finds one captive photo (hyena, Sudan), several from other states, and three templates (four-horned antelope, pangolin, skimmer) with no acceptable Gujarat photo.
**Purpose:** keep the wildlife photographs true to Gujarat, with correct credit, before any file is changed.
**Interacts with:** `src/data/photos.js`, `src/assets/images/CREDITS.md` and the template docs, which change only after approval.

## [Number of people](docs/people-count.md)
**Covers:** the "how many people" list, the `X-People-Count` header, the prompt
line it adds, its limits and tests.
**How it works:** the preview screen requires a number from 1 to 8; the backend
accepts only those values and tells the model to show exactly that many people.
**Purpose:** reduce people being left out of group portraits.
**Interacts with:** template preview, the transform service, the generation
endpoint, `prompts.py` and the duplicate-request fingerprint.

## [Couples, families and groups](docs/multi-person.md)
**Covers:** why people disappeared, the group rules in all ten prompts, the camera's
2:3 crop, one-to-four-person tests and their limits.
**How it works:** shared blocks ask the model to count, keep and re-dress everyone.
**Purpose:** portraits of more than one person.
**Interacts with:** wildlife templates, camera capture and the AI generation backend.

## [Prompt redesign proposal](docs/prompt-redesign-proposal.md)
**Covers:** an earlier prompt proposal for the old themes. Superseded, never used.

## [AI generation backend](docs/ai-generation-backend.md)
**Covers:** setup, files, endpoints, modes, the WaveSpeed request, the enforced
1K 2:3 PNG output, cost
protection, privacy, the non-billable key and model check, the measured results of
both real generations, the free `npm run check-ai` check, how to enable paid generation, the 10 template prompts and automated tests.
**How it works:** validates and cleans the photo, adds the template's prompt,
submits once to WaveSpeed, polls, and holds the image in memory for the kiosk.
**Purpose:** real AI portraits without exposing the key or prompts, with strict
limits on spending.
**Interacts with:** `aiClient.js` through `/api` (Vite proxy in development) and
the template IDs in `src/data/templates.js`.

## [Tablet access](docs/tablet-access.md)
**Covers:** the protections on the backend, pairing a tablet, the HTTPS design with
`deploy/Caddyfile.example`, and what has not been set up.
**How it works:** staff enter `KIOSK_TOKEN` at `/api/pair`; the server sets a secure
cookie that the kiosk's requests carry. The development and preview servers refuse
`/api` to other devices.
**Purpose:** let only the event tablet spend money.
**Interacts with:** the AI generation backend, `vite.config.js`
(`dev/localApiOnly.js`) and the processing screen's `unavailable` message.

## [Visitor privacy notice](docs/privacy-notice.md)
**Covers:** where the notice appears, its text keys and open items.
**How it works:** a shared component on the template preview and photo review
screens.
**Purpose:** inform visitors before their photo leaves the tablet.
**Interacts with:** localization and the camera flow.

## [Result, QR download and print](docs/result-delivery.md)
**Covers:** the result screen, sample labelling, one portrait per visit, image size.
**How it works:** shows the processed image and leads to the QR and print screens.
**Purpose:** hand the visitor their portrait.
**Interacts with:** AI processing (source of the result), QR download, printing and
session cleanup.

## [QR download](docs/qr-download.md)
**Covers:** link creation, the phone page, expiry, configuration, and local testing
with `npm run booth` (`backend/run_local.py`).
**How it works:** the backend saves the PNG under a hashed random token, returns a
QR code, and serves it at `/d/<token>` until it expires.
**Purpose:** let visitors keep the original portrait without exposing anything else.
**Interacts with:** the AI generation backend, `DownloadPage.jsx` and tablet access.

## [Printing](docs/printing.md)
**Covers:** the print screen, the 4 x 6 stylesheet, hardware and limits.
**How it works:** the device print dialog prints a sheet holding only the portrait.
**Purpose:** a physical keepsake without cropping faces.
**Interacts with:** the result, the inactivity hold and a future Flutter bridge.

## [Booth connection](docs/booth-connection.md)
**Covers:** the "not reachable" bug, starting the backend, health check, failure
messages, timeouts and pairing.
**How it works:** `npm run dev` starts the backend when none answers
(`dev/startBackend.js`, including the QR download pages);
`services/aiClient.js` turns each kind of failure into its
own message.
**Purpose:** make a connection fault obvious and easy to fix.
**Interacts with:** AI processing, the AI generation backend, QR download and
tablet access.

## [Application audit](docs/audit.md)
**Covers:** findings of the 12 December 2026 review, causes and what was already
correct.
**Purpose:** explain why the fixes were made.
**Interacts with:** the feature documents it links to.

## [Installable app (PWA)](docs/pwa.md)
**Covers:** manifest, icons, caching rules, update timing, testing and Android
installation.
**How it works:** a generated service worker pre-caches the build only; updates
wait for an idle welcome screen.
**Purpose:** kiosk-style installation and offline start without storing visitor
data.
**Interacts with:** the welcome screen's idle state and deployment (HTTPS is
required).

## [Source control and deployment](docs/deployment.md)
**Covers:** the GitHub repository, the Vercel blocker and manual deployment
steps.
**How it works:** importing the repository in Vercel builds `dist/` and redeploys
on each push.
**Purpose:** get the HTTPS address needed for the camera and installation on a
tablet.
**Interacts with:** the PWA build.

## [Photo credits](src/assets/images/CREDITS.md)
**Covers:** source, author and licence of the twelve photographs.
**Purpose:** meet the CC BY-SA attribution terms.
**Interacts with:** welcome screen and template cards, which display the credits.

## docs/poster-upscale-10000px.md
Covers the one-off upscale of two Nal Sarovar poster backgrounds (1254x2000 and 1359x2000 WebP) to 10,000 px on the long side using Pillow Lanczos, saved as lossless PNG in `exports/` (6270x10000 and 6795x10000). Purpose: large-format print use. It is a standalone asset task with no interaction with the kiosk app code; note it is a plain resample and adds no real detail.

## docs/supabase-database.md
Covers the optional Supabase (PostgreSQL) usage log. `app/ledger_supabase.py` mirrors the SQLite ledger over Supabase's REST interface, with the limit checks in the locked database function `reserve_attempt`. It is chosen by `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` in `backend/.env`, fails closed (503 `unavailable`) when unreachable, and keeps photographs out of the database. The frontend is unchanged and holds no Supabase key.

## docs/node-backend.md
Describes the port of the FastAPI backend to Node.js and Express in `backend/server/`: one module per former Python module, the same routes, error codes, pairing cookie, spending limits and Seedream 5.5 / 1k / 2:3 / PNG / one-image rules. Settings still come from `backend/.env`. `npm run dev`, `api`, `booth`, `downloads` and `check-ai` now start Node. It lists what differs (sharp instead of Pillow, OpenCV.js for the face check) and how it was tested with fake providers only.

## docs/flutter-kiosk-app.md
Describes `kiosk_app/`, a Flutter WebView shell for the Android tablet that loads https://vibrant-gujarat-photo-booth.vercel.app/. It covers the kiosk behaviour (portrait, immersive, wake lock, camera only, own-host links only, back button disabled, offline retry), build and install steps, the pinned `permission_handler` version, the test results, the logo and splash screen (booth's sunrise-arch logo, generated into the Android resources), and the limits: no `/api` on Vercel yet, and no print bridge. It touches nothing else in the system and holds no secrets.

## docs/face-check-camera.md
Explains the in-browser face check on the camera screen: the countdown runs only while a face is seen, resets if it is lost, and a last check at the moment of the shot blocks the photo and flash if there is no face. Covers the OpenCV Haar cascade converted to JSON (`scripts/buildFaceCascade.mjs`, `faceDetector.js`, worker in `faceCheck.js`/`faceWorker.js`), the `useFaceCheck` hook and `LiveCamera` changes, the English/Gujarati/Hindi message, the fallback when the detector cannot run (backend face check still applies), known limits, and how it was tested.

## [Smooth performance](docs/smooth-performance.md)
Why the app lagged on weak tablets and the fixes: 720 px thumbnails of the 20 wildlife photographs for the gallery cards (made by `scripts/makeThumbs.mjs`, 6.2 MB -> 1.2 MB, wired through `photos.js` `thumb`, `templates.js` and `TemplateCard.jsx`), the two CSS masks on moving content replaced by a plain gradient strip / the existing shade, and the processing-screen photo reveal rewritten from `clip-path` to a transform-only sweep. The look of every screen is unchanged; the full photographs are still used for the preview and the home slideshow.

## Portrait archive and Render hosting (docs/supabase-database.md, docs/qr-download.md)
`backend/server/archive.js` saves every real AI portrait to the private Supabase bucket `portraits` and a `public.portraits` row (SQL in `backend/supabase/portraits.sql`) before the job counts as made; a failed save fails the generation and a retry collects the same paid task free. QR links store only a token hash and expiry, are streamed by the backend (`download.js` now takes an async store: archive, then temporary files for samples) and expiring never deletes the archive. Samples are never archived (code and a database check). Paid generation is refused (start-up and every request, before any credit is spent) unless the archive works: Supabase set up, bucket private, table readable. `index.js` listens on `HOST` (0.0.0.0 on Render); `render.yaml` describes the Node 22 web service (build, start, health check, paid generation off, secrets entered in the dashboard). Tests: `backend/server/tests/archive.test.js` with a fake Supabase.

## Supabase Edge Function backend (docs/supabase-edge-function.md)
The API is ported to one portable Deno/Web-API Edge Function `booth` (`supabase/functions/booth/`, bundled by `build.mjs` to `dist/index.ts` and pasted into the dashboard, JWT verification off). It is stateless: each job lives in `public.jobs` (`backend/supabase/edge.sql`), every status poll advances it once (poll WaveSpeed, claim, download, check, archive to the private bucket), the usage log reuses `attempts` and `reserve_attempt`. `vercel.json` forwards `/api/*` and the QR image to the function; `public/d.html` is the static QR download page. There is no device pairing: every device may use the booth, protected only by the paid switch and the spending limits. Same fixed output, 60 prompts, 60-minute links and permanent archive as the Node backend; no server-side face check. Tested in `backend/server/tests/edge.test.js`.

## Camera no longer looks stuck after the shot (docs/face-check-camera.md)
`LiveCamera.jsx` limits the last face check at the shot to 1.2 s (a face was already seen through the countdown) and shows a "Taking your photo..." spinner (`camera.saving`, en/gu/hi, `.live__saving` in `LiveCamera.css`) from the shot until the processing screen, so a slow tablet does not look frozen for 15 to 20 seconds.

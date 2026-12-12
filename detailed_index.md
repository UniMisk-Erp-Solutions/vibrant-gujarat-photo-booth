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
**Covers:** template data, carousel, preview, placeholder artwork and how to add
real photos.
**How it works:** the card in the middle of the carousel is selected; its index
is kept in navigation state.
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
**Covers:** permission, countdown, capture, review, errors, settings and privacy.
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
**Covers:** the waiting screen, mock and `api` modes, the output shape, errors,
cancellation and timeout.
**How it works:** screens call `transformPhoto()`, which uses the on-tablet mock
or the backend client, as set by `VITE_AI_MODE`.
**Purpose:** keep the screens independent of where the portrait is made.
**Interacts with:** the camera photo, the result screen, the inactivity hold,
session cleanup and the AI generation backend.

## [AI generation backend](docs/ai-generation-backend.md)
**Covers:** setup, files, endpoints, modes, the WaveSpeed request, the enforced
1K 2:3 PNG output, cost
protection, privacy, the non-billable key and model check, the measured results of
the first real generation, how to enable paid generation and automated tests.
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
**Covers:** the result screen, photo framing, QR placeholder, print preview, image
size and print density, and remaining work.
**How it works:** shows the processed image; download and print state that they
are not available yet.
**Purpose:** define where delivery features will plug in.
**Interacts with:** AI processing (source of the result) and session cleanup.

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
**Covers:** source, author and licence of the three photographs.
**Purpose:** meet the CC BY-SA attribution terms.
**Interacts with:** welcome screen and template cards, which display the credits.

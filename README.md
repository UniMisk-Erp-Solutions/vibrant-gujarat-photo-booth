# Vibrant Gujarat AI Photo Booth

One React kiosk application for an Android tablet in portrait mode.
Visitors use their phones only to scan a QR code and download their photo.

## Run

```
npm install
npm run dev
```

`npm run dev` also starts the backend if none is running
([details](docs/booth-connection.md)). For QR download on a phone, run `npm run
booth` first (first-time setup
in [docs/ai-generation-backend.md](docs/ai-generation-backend.md)). Real AI is the
default; `npm run check-ai` says whether it is ready, without spending anything.
For development only, `VITE_AI_MODE=mock` in `.env.local` makes a labelled sample
without a backend. Production builds ignore it.

Open http://localhost:5173. `npm run dev -- --host` also shows the app to other
devices on the Wi-Fi at the `Network` address Vite prints, but they cannot use
`/api`, and without HTTPS they cannot use the camera. For the event tablet see
[docs/tablet-access.md](docs/tablet-access.md).

Production build: `npm run build`, then `npm run preview`.

## Structure

| Folder              | Contents                                     |
| ------------------- | -------------------------------------------- |
| `src/components`    | Reusable UI (layout, header, button, language) |
| `src/pages`         | One file per screen                          |
| `src/navigation`    | Screen names and the current-screen state     |
| `src/assets`        | Photographs (credits in `images/CREDITS.md`)  |
| `src/styles`        | Design tokens and global CSS                 |
| `src/data`          | Static event settings                        |
| `src/localization`  | English, Gujarati and Hindi text             |
| `src/services`      | Device, API and session handling             |
| `src/hooks`         | Inactivity timer and busy holds              |

Component and page styles sit next to their component.

## Visitor journey

Welcome → template selection → template preview → camera → AI processing (starts as soon as the photo is taken) → result → QR download or print → Finish.

Templates are listed in `src/data/templates.js`. Each uses a licensed
photograph, registered in `src/data/photos.js` and credited in
`src/assets/images/CREDITS.md`.

## Camera

The front camera opens on "Use This Template", counts down 5 seconds and takes
one lossless PNG at the camera's resolution. The photo is kept in memory only
and is released when the visit ends. Countdown, preferred size and mirroring are
in `src/data/eventConfig.js`.

Browsers allow the camera only on `https://` or `localhost`. To test on a tablet
connected by USB (with USB debugging on), run `npm run dev`, then
`adb reverse tcp:5173 tcp:5173`, and open `http://localhost:5173` on the tablet.

## AI processing

The screens call `transformPhoto()` in `src/services/transformService.js`. The
backend in `backend/` decides whether real AI is used; anything else is labelled as
a demo. Portraits are fixed at 1K, 2:3, PNG. Real generation has been tried once
successfully. Real AI is the default provider, but nothing is
spent until `PAID_GENERATION_ENABLED=true` in `backend/.env`, and then only
paired devices can use it, once per visit. See
[docs/ai-generation-backend.md](docs/ai-generation-backend.md).

Tests: `npm test` runs the frontend and the Node.js backend tests.

## Result, download and print

[QR download](docs/qr-download.md) needs `PUBLIC_BASE_URL`;
[printing](docs/printing.md) uses the device's print dialog. Finish and the
inactivity timeout do the same cleanup and return the language to English.

## Inactivity timeout

After 60 seconds without a touch the kiosk returns to the welcome screen in
English, with no warning. A small countdown at the top right shows the time
left and restarts on every touch. Change `inactivitySeconds` in
`src/data/eventConfig.js`.

When adding camera, AI, upload, print or QR features:

- wrap uninterruptible work in `useSessionHold` or `holdSession`
  (`src/services/sessionHold.js`), and give each request its own time limit;
- register photos, images, streams and links with
  `src/services/sessionResources.js` so they are released when the visit ends.

## Installable app (PWA)

`npm run build` produces the manifest, icons and service worker
(`vite-plugin-pwa`, configured in `vite.config.js`). Test the built app with
`npm run preview` (port 4173); `npm run dev` has no service worker.

- Cached for offline use: the page, scripts, styles, fonts, images and icons.
- Never cached: photos, results, links and API responses. There is no runtime
  caching, and photos stay in memory only.
- A new version waits until the kiosk is on an untouched welcome screen, then
  reloads. It is looked for hourly.

To install on Android, serve `dist/` over HTTPS, open the address in Chrome and
choose menu (three dots) → "Add to Home screen" → "Install". Icons are in
`public/icons`.

## Adding text

Add the same key to `en.js`, `gu.js` and `hi.js`, then use `t('section.key')`.

## Needs outside setup

Public HTTPS hosting, a photo printer, and the Flutter wrapper (not started).

## Notes for later phases

- Browsers allow camera access only on `https://` or `localhost`, so the tablet
  cannot use the camera from a plain `http://` network address.
- An `https://` kiosk page cannot call an `http://` API. The planned setup serves
  both from one HTTPS address ([tablet access](docs/tablet-access.md)).
- Full screen starts on the first touch of the start button. To lock the tablet
  to this app, use Android screen pinning or a kiosk browser.

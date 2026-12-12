# Vibrant Gujarat AI Photo Booth

One React kiosk application for an Android tablet in portrait mode.
Visitors use their phones only to scan a QR code and download their photo.

## Run

```
npm install
npm run dev
```

Open http://localhost:5173. For a tablet on the same Wi-Fi, run
`npm run dev -- --host` and open the `Network` address Vite prints.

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

Welcome → template selection → template preview → camera → photo → AI processing (mock) → result → QR download or print (placeholders) → Finish.

Templates are listed in `src/data/templates.js`. Three use licensed
photographs; the other seven use original placeholder artwork from
`src/assets/templates`. To add a real photo, import it and change that
template's `image` and `credit`.

## Camera

The front camera opens on "Use This Template", counts down 5 seconds and takes
one lossless PNG at the camera's resolution. The photo is kept in memory only
and is released when the visit ends. Countdown, preferred size and mirroring are
in `src/data/eventConfig.js`.

Browsers allow the camera only on `https://` or `localhost`. To test on a tablet
connected by USB (with USB debugging on), run `npm run dev`, then
`adb reverse tcp:5173 tcp:5173`, and open `http://localhost:5173` on the tablet.

## AI processing

The screens call `transformPhoto()` in `src/services/transformService.js`. It
currently uses a mock (`mockTransform.js`) that waits and returns the photo with
a sample frame. To connect the Python API, replace `requestTransformation()`
(an example is in the file) and set `VITE_API_BASE_URL`. Mock delay, a forced
failure for testing and the request time limit are under `processing` in
`src/data/eventConfig.js`. The kiosk cannot time out while a request is running.

## Result, download and print

The QR screen shows an empty placeholder. Draw a real code only when the backend
returns an HTTPS address for the photo. The print screen previews a 4 × 6 inch
sheet; no printer is connected. Finish and the inactivity timeout do the same
cleanup and return the language to English. Register any download link with
`onSessionEnd` so it is cleared too.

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

## Not implemented yet

real AI processing (Python API on a separate PC), printing and QR download.

## Notes for later phases

- Browsers allow camera access only on `https://` or `localhost`, so the tablet
  cannot use the camera from a plain `http://` network address.
- An `https://` kiosk page cannot call an `http://` API, so the Python API will
  need HTTPS too.
- Full screen starts on the first touch of the start button. To lock the tablet
  to this app, use Android screen pinning or a kiosk browser.

# Installable app (PWA)

## Purpose
Install the kiosk on the Android tablet and let it start without a network.

## Implementation
- `vite-plugin-pwa` in `vite.config.js`: manifest "Vibrant Gujarat Photo Booth" /
  "Gujarat Booth", standalone, portrait, theme `#244A3B`, background `#FAF7F0`.
- Icons in `public/icons` (192, 512, maskable 512).
- The service worker pre-caches build files only. There is no runtime caching, so
  photos, results, links and API responses are never stored. `/api/` and `/d/` are
  excluded from the offline fallback.
- `services/pwaService.js` and `hooks/useAppUpdate.js` apply a new version only
  on an untouched welcome screen, checking hourly.

## Test
```
npm run build
npm run preview
```
Open http://localhost:4173. `npm run dev` has no service worker.

## Install on Android
Open the HTTPS address in Chrome → menu (three dots) → "Add to Home screen" →
"Install".

## Verified
In desktop Chrome with a simulated camera: installability, offline start, cache
contents and update timing. Not yet tried on a real tablet or phone.

# App foundation

## Purpose
One React kiosk app for an Android tablet in portrait mode. There is no separate
mobile app: visitors will use their phones only to scan a QR code and download
their photo. AI processing goes through the Python backend in `backend/`.

## Stack
React 19, Vite 8, plain CSS, lucide-react icons. Fonts are bundled
(`@fontsource/*`), so no font request leaves the device.

## Implementation
- **Entry:** `src/main.jsx` renders `src/App.jsx` in `StrictMode`.
- **Navigation:** no router and no URLs. Screen names are in
  `src/navigation/screens.js`; `useKioskNavigation.js` holds the screen, chosen
  template, photo and result as React state.
- **Screens:** `renderScreen()` in `App.jsx` maps each screen name to a page.
- **Layout:** `KioskLayout` = header + content + language selector. The default
  header is `Header`; inner screens use `TopBar` with a Back button. The
  download and print screens have their own Back button instead.
- **Design tokens:** `src/styles/tokens.css`. Palette: forest `#244A3B`, sand
  `#E9DDC9`, terracotta `#B96545`, cream `#FAF7F0`. Minimum touch target 4rem.
- **Settings:** `src/data/eventConfig.js`.
- **Full screen:** `fullscreenService.enterKioskMode()` requests full screen and
  portrait lock on the start button; refusals are ignored.

## Visitor journey
Welcome → template selection → template preview → camera → processing (the photo is sent on at once) →
result → QR download or print → Finish.

## Run
```
npm install
npm run dev
```
Then open http://localhost:5173.

# Flutter kiosk app (Android)

## Purpose
A small Android app that opens the live photo booth, https://vibrant-gujarat-photo-booth.vercel.app/,
full screen on the tablet. It is a thin shell: the booth itself stays the React site, so a
new Vercel deployment reaches every tablet without a new APK.

## Where it is
`kiosk_app/` (Flutter project). Output: `kiosk_app/build/app/outputs/flutter-apk/app-release.apk`.

## What it does
- Opens the booth address in a WebView, portrait only, with the system bars hidden and
  the screen kept awake.
- Allows the camera and nothing else (microphone and other requests are refused).
- Shows only the booth's own https pages. Links anywhere else are ignored.
- The back button does nothing, so a visitor cannot leave the booth.
- If the page cannot load, shows a "cannot connect" screen and retries every 10 seconds.
- Holds no key, pairing code or secret. The address is the only setting, in `lib/kiosk_config.dart`.

## Build
```
cd kiosk_app
C:\src\flutter\bin\flutter build apk --release
```
The first build downloads Gradle and takes several minutes. `permission_handler` is pinned to 12.x
because 13.x needs Android SDK 37, which is not installed. The release build is signed with the
debug key; create a proper signing key before putting it in a store.

## Install
Copy the APK to the tablet and open it (allow installs from that source), or run
`adb install -r app-release.apk`.

## Tested
Flutter analyze (no issues), 2 unit tests for the address check, and a run on the Android
tablet emulator: the live site loads, the camera permission prompt appears, and the
Single/Duo/Family page opens.

## Known limits
- Portraits need the backend. The Vercel site has no `/api` yet (it answers 404), so the booth
  shows "Booth computer not reachable" until `/api/*` and `/d/*` are forwarded to the Node
  backend over public HTTPS. The pairing cookie needs that same-address setup.
- `window.print()` does nothing in a WebView; the app has no print bridge yet.

## Logo and splash screen
The app uses the booth's own sunrise-arch logo (from `public/icons`), not the default Flutter one.
- `kiosk_app/assets/icon.png`: the full icon for older Android versions.
- `kiosk_app/assets/icon_foreground.png`: the logo on transparent, inside the safe zone, used for the
  adaptive launcher icon (forest green `#244A3B` background) and the splash screen.
- Generated with `flutter_launcher_icons` and `flutter_native_splash` (settings at the end of
  `kiosk_app/pubspec.yaml`). To change the logo, replace the two PNGs and run
  `dart run flutter_launcher_icons` and `dart run flutter_native_splash:create`, then rebuild.
- The splash is the logo centred on the same green as the booth, so there is no flash of a different colour.

## Low-end tablets
- **Smaller APKs per processor:** build with `flutter build apk --release --split-per-abi --obfuscate --split-debug-info=build/symbols`.
  `app-armeabi-v7a-release.apk` (12.2 MB, 32-bit, the lowest tablets) and `app-arm64-v8a-release.apk` (14.7 MB, 64-bit)
  replace the old 42 MB all-in-one file. Code and resource shrinking (R8) are on for release builds.
- **Steadier drawing:** Impeller is switched off in the manifest (older GPUs cope better with the classic renderer),
  the load bar is still instead of animated, and the WebView has no overscroll stretch and ignores the tablet's font scale.
- **Gallery images:** the gallery cards decode off the main thread and load as they scroll into view
  (`loading="lazy"`, `decoding="async"` in `TemplateCard.jsx` and `ExperienceSelectionPage.jsx`). This takes effect on the live site after the next Vercel deploy.
- **Requirements:** Android 7.0 (API 24) or newer, and an up-to-date Android System WebView (the booth uses modern web features).
- **Still heavy:** the 20 animal photos are 1200 to 1920 px wide (up to 660 KB each). On a 1 to 2 GB device the WebView
  logs "tile memory limits exceeded". Smaller copies for the gallery cards would help most; not done yet.
- **Tested** on a 1 GB-class emulator (no real low-end tablet): installs, starts and runs the booth; emulator frame timings are
  not meaningful because its graphics are software-drawn.

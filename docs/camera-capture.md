# Camera capture

## Purpose
Take one photograph of the visitor with the front camera, automatically.

## Flow
1. `LiveCamera` mounts and `useCamera` requests the front camera.
2. Once the picture is live, `useCountdown` counts down 5 seconds.
3. `capturePhoto()` copies the frame at the camera's own resolution as lossless
   PNG. A frame wider than 2:3 is cropped at the sides, matching the live preview
   and the portrait and keeping the face large.

On the review screen the visitor can press "Continue" or "Retake Photo". Retake
discards the photo and opens the camera again.
4. "Capture!" and a flash show for 0.7 s, then `PhotoReview` shows the photo and
   the camera switches off.

## Files
`pages/CameraPage.jsx`, `components/LiveCamera.jsx`, `components/PhotoReview.jsx`,
`hooks/useCamera.js`, `hooks/useCountdown.js`, `services/cameraService.js`.

## Settings (`eventConfig.camera`)
`countdownSeconds` 5, preferred size 1920 × 1080, `mirrorSavedPhoto` false (the
preview is always mirrored).

## Errors
`denied`, `unavailable`, `failed`, `interrupted`, `unsupported`, each with a
translated message and "Try Again". A stream that shows no picture within 10 s,
or stays muted for 3 s, is treated as an error.

## Data handling
On the tablet the photo stays in memory only. In `api` mode, pressing Continue
sends it to the backend and on to the AI provider (see
[privacy notice](privacy-notice.md)). Its object URL and the camera stream are
registered in `services/sessionResources.js` and released when no longer needed
or when the visit ends. The inactivity timeout is held during the countdown.

## Limits
Browsers allow the camera only on `https://` or `localhost`. Tested with a
simulated camera; not yet with a real tablet camera.

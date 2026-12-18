# Face check on the camera screen

## Purpose
The photo is taken only when a face is in front of the camera. With no face, the countdown does
not start and the screen says so. This stops empty or wrong photos before they are taken, and
before anything is sent to the backend (which still has its own face check as a second line).

## How it behaves
1. The camera opens and the live picture shows as before.
2. Several times a second the screen looks at a small grey copy of the part of the picture that will
   be saved (the centre 2:3 crop, the same one `capturePhoto` saves). A face outside that part does not count.
3. **No face:** a message sits low on the screen, "We cannot see your face. Please look at the camera so your
   face is clearly visible. The photo is taken only when we can see you." No countdown runs.
4. **Face seen** (twice in a row): the 5-second countdown starts.
5. **Face lost** (three misses in a row, about 0.75 s) during the countdown: the countdown stops, the message
   returns, and when the face comes back the countdown restarts from 5.
6. **At the moment of the shot** one more fresh check is made. If there is no face, no photo is taken and no flash shows.
Wording is in English, Gujarati and Hindi (`camera.noFace` in `src/localization`).

## How it works
- Detector: OpenCV's frontal-face Haar cascade (the same family the backend uses), converted to
  `src/services/faceCascade.json` by `scripts/buildFaceCascade.mjs`. Licence notice: `src/services/faceCascade.NOTICE.txt`.
  `src/services/faceDetector.js` is a small dependency-free implementation (integral images, scaled windows, neighbour grouping).
  Faces smaller than 22% of the frame width (too far away to be the visitor) are ignored.
- It runs in a Web Worker (`faceWorker.js`, started by `faceCheck.js`) so the screen stays smooth on weak tablets. If a worker
  cannot load, it runs on the page. About 4 checks a second on a 128 x 192 grey picture; nothing is stored or sent.
- `src/hooks/useFaceCheck.js` turns single checks into a steady signal and offers `confirm()` for the last look.
  `src/components/LiveCamera.jsx` uses it; `faceFrame.js` makes the small picture.
- The detector is loaded only when the camera opens (about 60 KB over the wire), not with the rest of the app.

## If the face check cannot run
After three failed checks in a row the screen carries on without it (the old behaviour: countdown, photo). The backend then
still refuses a photo with nobody in it, so no portrait is paid for. A normal modern WebView runs it.

## Limits
- It is a classic detector: it wants a roughly front-on face with decent light. Strong angles, hats pulled low or very dark
  rooms can make it say "no face". Animal faces on posters can occasionally fool it.
- Tested with a real face at several sizes and positions, an empty wall, noise, and the 22 animal photos (3 of them
  are falsely seen as faces at the chosen strictness). Not yet tried with a real camera in a real room.

## Tests
`tests/faceDetector.test.js` (detector on a public-domain face picture in `tests/fixtures/face.jpg`, the steady-signal rules, and the
wording). Checked in the browser with a drawn fake camera: no face gives the message and no countdown; a face starts the countdown;
the face leaving stops it; a staying face gives the photo; leaving at the last second gives no photo and no flash.

## Slow tablets: no stuck camera after the shot
The last face check at the moment of the shot now waits at most 0.8 s (`LAST_LOOK_MS` in `LiveCamera.jsx`); a face was already seen all through the countdown, so after that the photo is taken anyway. From the shot until the next screen a "Taking your photo..." message with a spinner shows (`camera.saving` in en/gu/hi), so the booth never looks frozen.
The shot is also encoded as JPEG 0.95 (not PNG) so a weak tablet is not held up, and the pause after the flash is 250 ms; the booth moves to the AI screen right after.

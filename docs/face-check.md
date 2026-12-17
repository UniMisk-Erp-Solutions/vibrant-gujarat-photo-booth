# Face check before generation (17 December 2026)

## Purpose
If the camera showed an empty room, the AI still made a portrait and invented a
stranger. A photograph with no face in it is now refused before anything is paid
for, and the visitor sees an error instead of a portrait.

## How it works
1. The browser sends the photo as before. The server prepares it, then runs
   `backend/app/faces.py` on it (in `POST /api/generations`).
2. `has_face` uses two of OpenCV's bundled frontal-face detectors on a greyscale
   copy of at most 960 px. Either one finding a face is enough. The photo stays on
   this computer and is not stored.
3. With no face the server answers `422` with code `no_face`. This happens before the
   usage limits and before WaveSpeed, so no paid request is made, nothing is counted
   against the visit, and the visitor can retake the photo and ask again.
4. `src/services/aiClient.js` turns `no_face` into the error `noFace`. The
   processing screen shows `processing.errors.noFace` (English, Gujarati, Hindi) and
   only the "Back to My Photo" button: "Try Again" is hidden because the same photo
   would be refused again.

## Settings
`REQUIRE_FACE` in `backend/.env` (default `true`). It exists only so tests and
fake-camera browser runs can switch it off; nothing in a request can. New
dependencies: `opencv-python-headless` (4.x, which includes the detector files;
5.x does not) and `numpy`, in `backend/requirements.txt`.

## Limits
- It is a lenient check, tuned to avoid turning away real visitors. A very dark,
  blurred or heavily covered face may be missed, so a real visitor could be asked to
  retake. A face on a poster or a screen may pass.
- It cannot count people or tell humans from animals reliably: the detectors can
  fire on an animal's face or busy scenery, so it does not prove that a person is
  present. It only stops the plain empty-view case.
- It was checked on public photographs of people and on empty and scenery images,
  not on real visitors at the booth. Watch for refused real visitors in the first
  sessions.
- It does not change the model, 1K, 2:3, PNG, one image, pairing or limits.

## Tests
- Backend: a blank photo is refused with `no_face` and the fake provider receives
  nothing; a photo with a face goes through; a retaken photo after a refusal still
  gets its portrait; the setting defaults to on.
- Frontend: `no_face` maps to `noFace`, which has a message.
- Browser (fake camera, fake provider): the empty camera view gave the error
  screen, no provider call and a working "Back to My Photo".

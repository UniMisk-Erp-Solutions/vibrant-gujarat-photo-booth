# Inactivity timeout

## Purpose
Clear an abandoned visit so the next visitor starts fresh.

## Behaviour
- After 60 s without a touch (`eventConfig.inactivitySeconds`) the kiosk returns
  to the welcome screen in English. There is no warning.
- A small countdown at the top right restarts on every touch. It is not shown on
  the welcome screen.
- On an untouched English welcome screen the timer is off. If the language was
  changed there, it still runs, invisibly, and restores English.

## Implementation
- `hooks/useInactivityTimeout.js` compares clock times, so it stays correct if
  the tablet sleeps. A tap arriving after the limit does not revive the session.
- `components/InactivityTimer.jsx` draws the badge; a screen change restarts it.
- `services/sessionHold.js` and `hooks/useSessionHold.js` suspend the timer
  during the camera countdown and AI processing.
- `App.jsx` `finish()` = restart the visit and reset the language. Finish uses
  the same function.
- `services/sessionResources.js` `endSession()` revokes photo and result URLs,
  stops camera streams and clears `sessionStorage`.

## For new features
Hold the session around uninterruptible work and give it its own time limit.
Register anything belonging to a visitor with `sessionResources`.

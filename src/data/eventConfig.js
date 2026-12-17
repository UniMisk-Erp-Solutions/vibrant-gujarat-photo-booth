// Static settings for the event. Visible text belongs in src/localization.
export const EVENT_CONFIG = {
  // Ask the browser for full screen on the visitor's first touch.
  requestFullscreen: true,
  orientation: 'portrait',

  // After this long without a touch the kiosk returns to the welcome screen.
  inactivitySeconds: 60,

  // Largest choice in the "how many people" list; MAX_PEOPLE in backend/app/prompts.py
  maxPeople: 8,

  camera: {
    countdownSeconds: 5,
    // Preferred size; the camera supplies the closest it supports
    idealWidth: 1920,
    idealHeight: 1080,
    // The live preview is always mirrored. The stored photo is true to life, so
    // any lettering on clothing reads correctly. Set true to store it mirrored.
    mirrorSavedPhoto: false,
  },

  processing: {
    // Mock only: how long the pretend transformation takes, and whether it fails
    mockDelayMs: 13000,
    mockFailure: false,
    // Give up on the backend after this long and offer to try again. Longer than
    // the backend's own limit (150 s), so a slow portrait is not abandoned early.
    timeoutMs: 180000,
    messageIntervalMs: 2500,
  },
};

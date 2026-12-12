// While any hold is active the inactivity timeout is suspended. Take one around
// work that must not be interrupted: AI generation, uploads, printing, and the
// camera's pose countdown.
//
//   const release = holdSession('upload');
//   try { await upload(photo); } finally { release(); }
//
// In a component, useSessionHold(isBusy) does the same and releases on unmount.
// Always give network and printer calls their own time limit, because a hold
// that is never released keeps the kiosk from resetting.

const holds = new Set();
const listeners = new Set();
const notify = () => listeners.forEach((listener) => listener());

export function holdSession(reason) {
  // A fresh object per hold, so two uploads do not release each other
  const hold = { reason };
  holds.add(hold);
  notify();
  return () => {
    if (holds.delete(hold)) notify();
  };
}

export const isSessionHeld = () => holds.size > 0;

export function subscribeToSessionHold(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

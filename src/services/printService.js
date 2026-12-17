// Printing goes through the device's own print dialog. The app cannot know whether
// paper actually came out, so it never claims that it did.
import { holdSession } from './sessionHold.js';

// A print dialog that never reports back must not stop the kiosk resetting
const HOLD_LIMIT_MS = 120000;

// window.print() silently does nothing in an Android WebView (such as Flutter's),
// which will need a native print bridge
export const canPrint = () =>
  typeof window.print === 'function' && !/; wv\)/.test(navigator.userAgent);

// Holds the visit open while the dialog is up. Returns a function that releases it.
export function printPage() {
  const release = holdSession('print');
  const done = () => {
    clearTimeout(timer);
    window.removeEventListener('afterprint', done);
    release();
  };
  const timer = setTimeout(done, HOLD_LIMIT_MS);
  window.addEventListener('afterprint', done);
  window.print();
  return done;
}

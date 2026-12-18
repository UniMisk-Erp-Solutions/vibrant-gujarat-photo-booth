// "Is a face in front of the camera?" for the camera screen. Runs the detector in
// a worker when the browser has one, otherwise on the page. Nothing leaves the
// device and no picture is kept: each small grey frame is dropped after the check.
import { FRAME } from './faceFrame.js';

// Starts a checker: { detect(grey) → Promise<boolean>, close() }.
// detect rejects if the detector cannot run, so the caller can carry on without it.
export function startFaceCheck() {
  let worker = null;
  try {
    worker = new Worker(new URL('./faceWorker.js', import.meta.url), { type: 'module' });
  } catch {
    worker = null;
  }
  if (!worker) return startOnPage();

  let counter = 0;
  let onPage = null;
  const waiting = new Map();
  const failAll = () => {
    for (const { reject } of waiting.values()) reject(new Error('The face check stopped'));
    waiting.clear();
  };
  // A worker that cannot load (an old WebView): later checks run on the page instead
  const giveUpWorker = () => {
    failAll();
    worker.terminate();
    onPage = onPage ?? startOnPage();
  };
  worker.onmessage = ({ data }) => {
    const call = waiting.get(data.id);
    if (!call) return;
    waiting.delete(data.id);
    if (data.error) call.reject(new Error('The face check failed'));
    else call.resolve(data.found);
  };
  worker.onerror = giveUpWorker;
  worker.onmessageerror = giveUpWorker;

  return {
    detect(grey) {
      if (onPage) return onPage.detect(grey);
      return new Promise((resolve, reject) => {
        counter += 1;
        waiting.set(counter, { resolve, reject });
        worker.postMessage({ id: counter, grey }, [grey.buffer]);
      });
    },
    close() {
      failAll();
      worker.terminate();
    },
  };
}

// Same check on the page itself, loaded only when a worker is not possible
function startOnPage() {
  const ready = Promise.all([import('./faceDetector.js'), import('./faceCascade.json')]).then(
    ([{ createFaceDetector }, cascade]) => createFaceDetector(cascade.default, FRAME.width, FRAME.height),
  );
  return {
    detect: (grey) => ready.then((detect) => detect(grey).length > 0),
    close() {},
  };
}

// How the camera screen turns single checks into a steady "face is there" signal:
// a face must be seen twice in a row to count, and missed three times in a row to be lost,
// so one blurred frame does not start or stop the countdown.
export const HITS_NEEDED = 2;
export const MISSES_ALLOWED = 3;

export function nextPresence(state, found) {
  const hits = found ? state.hits + 1 : 0;
  const misses = found ? 0 : state.misses + 1;
  let present = state.present;
  if (!present && hits >= HITS_NEEDED) present = true;
  if (present && misses >= MISSES_ALLOWED) present = false;
  return { present, hits, misses };
}

export const FIRST_PRESENCE = { present: false, hits: 0, misses: 0 };

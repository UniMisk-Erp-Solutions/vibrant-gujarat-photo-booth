// Everything that belongs to one visitor and must not outlive their session.
// Register it here and endSession() releases it, whether the visitor pressed
// "Start Over", went back to the welcome screen or walked away.
//
// Features holding visitor data (camera, AI, a future QR link) use these helpers:
//   trackSessionStream(await navigator.mediaDevices.getUserMedia(...))
//   createSessionObjectUrl(photoBlob)
//   onSessionEnd(() => ...)   for anything else, such as clearing a download link

const cleanups = new Set();
// Release function for each URL or stream, so it can be freed before the end
const releasers = new Map();

export function onSessionEnd(cleanup) {
  cleanups.add(cleanup);
  return () => cleanups.delete(cleanup);
}

function track(resource, free) {
  const release = () => {
    cleanups.delete(release);
    releasers.delete(resource);
    free();
  };
  releasers.set(resource, release);
  cleanups.add(release);
  return resource;
}

export function createSessionObjectUrl(blob) {
  const url = URL.createObjectURL(blob);
  return track(url, () => URL.revokeObjectURL(url));
}

export function trackSessionStream(stream) {
  return track(stream, () => stream.getTracks().forEach((item) => item.stop()));
}

export const releaseSessionObjectUrl = (url) => releasers.get(url)?.();
export const releaseSessionStream = (stream) => releasers.get(stream)?.();

export function endSession() {
  const pending = [...cleanups];
  cleanups.clear();
  pending.forEach((cleanup) => {
    // One failing cleanup must not leave the rest of a visitor's data behind
    try {
      cleanup();
    } catch (error) {
      console.error('Session cleanup failed', error);
    }
  });
  window.sessionStorage.clear();
}

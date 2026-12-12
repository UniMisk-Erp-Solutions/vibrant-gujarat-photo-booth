// Service worker registration. A new version is downloaded in the background and
// waits; the app applies it only when no visitor is using the kiosk, because
// applying it reloads the page. (In `npm run dev` there is no service worker.)
import { registerSW } from 'virtual:pwa-register';

const CHECK_EVERY_MS = 60 * 60 * 1000;

let updateReady = false;
const listeners = new Set();

const activate = registerSW({
  onNeedRefresh() {
    updateReady = true;
    listeners.forEach((listener) => listener());
  },
  // A kiosk is rarely reloaded, so look for a new version now and then
  onRegisteredSW(_url, registration) {
    if (registration) {
      setInterval(() => registration.update().catch(() => {}), CHECK_EVERY_MS);
    }
  },
});

export const applyUpdate = () => activate(true);

export const isUpdateReady = () => updateReady;

export function subscribeToUpdate(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

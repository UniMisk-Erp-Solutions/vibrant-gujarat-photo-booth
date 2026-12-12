import { EVENT_CONFIG } from '../data/eventConfig.js';

// Must be called from a user gesture. Unsupported or refused requests are ignored
// because the kiosk stays usable in a normal browser window.
export async function enterKioskMode() {
  if (!EVENT_CONFIG.requestFullscreen || document.fullscreenElement) return;

  try {
    await document.documentElement.requestFullscreen?.();
    await screen.orientation?.lock?.(EVENT_CONFIG.orientation);
  } catch {
    // Desktop browsers usually refuse the orientation lock.
  }
}

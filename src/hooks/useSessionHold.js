import { useEffect, useSyncExternalStore } from 'react';
import { holdSession, isSessionHeld, subscribeToSessionHold } from '../services/sessionHold.js';

// Suspends the inactivity timeout for as long as `active` is true.
export function useSessionHold(active, reason) {
  useEffect(() => (active ? holdSession(reason) : undefined), [active, reason]);
}

export function useIsSessionHeld() {
  return useSyncExternalStore(subscribeToSessionHold, isSessionHeld);
}

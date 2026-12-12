import { useEffect, useSyncExternalStore } from 'react';
import { applyUpdate, isUpdateReady, subscribeToUpdate } from '../services/pwaService.js';

// Installs a waiting update as soon as `safe` is true.
export function useAppUpdate(safe) {
  const ready = useSyncExternalStore(subscribeToUpdate, isUpdateReady);

  useEffect(() => {
    if (ready && safe) applyUpdate();
  }, [ready, safe]);
}

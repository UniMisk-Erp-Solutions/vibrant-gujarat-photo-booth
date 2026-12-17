import { useCallback, useEffect, useRef, useState } from 'react';
import { transformPhoto } from '../services/transformService.js';
import { useSessionHold } from './useSessionHold.js';

// Runs one transformation for as long as the calling screen is mounted. Leaving
// the screen cancels it. The kiosk cannot time out while a request is running.
export function useTransformation({ photo, templateId, experience, people, onComplete }) {
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useSessionHold(!error, 'ai-processing');

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    // Deferred by a tick, so an effect that React immediately repeats cancels
    // before anything is sent and the backend receives one request only.
    const start = setTimeout(() => {
      transformPhoto({ photo, templateId, experience, people, signal }).then(
        (result) => {
          if (!signal.aborted) onCompleteRef.current(result);
        },
        (failure) => {
          if (signal.aborted) return;
          console.error(failure, failure.cause);
          setError(failure.code);
        },
      );
    }, 0);

    return () => {
      clearTimeout(start);
      controller.abort();
    };
  }, [photo, templateId, experience, people, attempt]);

  const retry = useCallback(() => {
    setError(null);
    setAttempt((count) => count + 1);
  }, []);

  return { error, retry };
}

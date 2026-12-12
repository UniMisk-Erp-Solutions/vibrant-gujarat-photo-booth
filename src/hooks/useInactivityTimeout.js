import { useEffect, useRef, useState } from 'react';

// Scroll is included so that a carousel still gliding after a swipe counts
const ACTIVITY_EVENTS = ['pointerdown', 'touchstart', 'touchmove', 'wheel', 'keydown', 'click', 'scroll'];
const LISTENER_OPTIONS = { capture: true, passive: true };
const TICK_MS = 250;

// One timer for the whole kiosk. It compares clock times instead of counting
// ticks, so it stays correct if the tablet sleeps or throttles the page.
//
// Returns the whole seconds left, or null while the timer is not running.
export function useInactivityTimeout({ enabled, paused, idleMs, resetKey, onTimeout }) {
  const onTimeoutRef = useRef(onTimeout);
  onTimeoutRef.current = onTimeout;
  const [secondsLeft, setSecondsLeft] = useState(null);

  useEffect(() => {
    if (!enabled || paused) return undefined;
    let lastActivity = Date.now();
    const fullSeconds = Math.ceil(idleMs / 1000);
    setSecondsLeft(fullSeconds);

    // A tap that arrives after the limit, such as the first one after the tablet
    // wakes, must not revive the previous visitor's session.
    const handleActivity = () => {
      if (Date.now() - lastActivity >= idleMs) return;
      lastActivity = Date.now();
      // Updated here, not on the next tick, so the reset shows at once
      setSecondsLeft(fullSeconds);
    };

    const timer = setInterval(() => {
      const remaining = idleMs - (Date.now() - lastActivity);
      if (remaining > 0) {
        setSecondsLeft(Math.ceil(remaining / 1000));
        return;
      }
      clearInterval(timer);
      onTimeoutRef.current();
    }, TICK_MS);

    ACTIVITY_EVENTS.forEach((name) => window.addEventListener(name, handleActivity, LISTENER_OPTIONS));

    return () => {
      clearInterval(timer);
      ACTIVITY_EVENTS.forEach((name) =>
        window.removeEventListener(name, handleActivity, LISTENER_OPTIONS),
      );
      setSecondsLeft(null);
    };
  }, [enabled, paused, idleMs, resetKey]);

  return secondsLeft;
}

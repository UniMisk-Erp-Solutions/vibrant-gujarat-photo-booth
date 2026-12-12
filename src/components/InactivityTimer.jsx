import { EVENT_CONFIG } from '../data/eventConfig.js';
import { useInactivityTimeout } from '../hooks/useInactivityTimeout.js';
import { useIsSessionHeld } from '../hooks/useSessionHold.js';
import { SCREENS } from '../navigation/screens.js';
import './InactivityTimer.css';

// Runs the inactivity timeout and shows the time left. It owns the countdown so
// that only this badge re-renders each second.
export default function InactivityTimer({ enabled, screen, onTimeout }) {
  const held = useIsSessionHeld();
  const totalSeconds = EVENT_CONFIG.inactivitySeconds;
  const secondsLeft = useInactivityTimeout({
    enabled,
    paused: held,
    idleMs: totalSeconds * 1000,
    resetKey: screen,
    onTimeout,
  });

  // The front page is where the countdown leads, so it never shows one
  if (secondsLeft === null || screen === SCREENS.welcome) return null;

  return (
    <div className="idle-timer" aria-hidden="true">
      <svg viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="18" />
        <circle
          className="idle-timer__ring"
          cx="20"
          cy="20"
          r="18"
          pathLength="1"
          style={{ strokeDashoffset: 1 - secondsLeft / totalSeconds }}
        />
      </svg>
      <span>{secondsLeft}</span>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { startFaceCheck, nextPresence, FIRST_PRESENCE } from '../services/faceCheck.js';
import { grabFrame, releaseFrame } from '../services/faceFrame.js';

// Time between checks. The next one starts only after the last has finished.
const INTERVAL_MS = 250;
// Checks that may fail in a row before the detector is given up on
const MAX_FAILURES = 3;

// Watches the camera picture and says whether a face is in front of it.
//
// status:  'loading' (detector starting) | 'ready' | 'unavailable' (it cannot run here)
// present: a face has been seen steadily
// checked: at least one check has finished, so "no face" is a result, not a wait
// confirm(): a fresh check right now; false means do not take the photo
export function useFaceCheck(videoRef, active) {
  const [state, setState] = useState({ status: 'loading', present: false, checked: false });
  const checker = useRef(null);
  const presence = useRef(FIRST_PRESENCE);

  useEffect(() => {
    if (!active) return undefined;
    let closed = false;
    let timer;
    presence.current = FIRST_PRESENCE;
    setState({ status: 'loading', present: false, checked: false });

    const face = startFaceCheck();
    checker.current = face;

    const check = async () => {
      const grey = grabFrame(videoRef.current);
      if (!grey) return null;
      return face.detect(grey);
    };

    let failures = 0;
    const tick = async () => {
      try {
        const found = await check();
        if (closed) return;
        failures = 0;
        if (found !== null) {
          presence.current = nextPresence(presence.current, found);
          setState({ status: 'ready', present: presence.current.present, checked: true });
        }
        timer = setTimeout(tick, INTERVAL_MS);
      } catch {
        if (closed) return;
        failures += 1;
        if (failures < MAX_FAILURES) {
          timer = setTimeout(tick, INTERVAL_MS);
        } else {
          // The detector cannot run on this device: carry on without it. The
          // backend still refuses a photo with nobody in it.
          setState({ status: 'unavailable', present: false, checked: true });
        }
      }
    };
    timer = setTimeout(tick, INTERVAL_MS);

    return () => {
      closed = true;
      clearTimeout(timer);
      face.close();
      checker.current = null;
      releaseFrame();
    };
  }, [active, videoRef]);

  const confirm = useCallback(async () => {
    const face = checker.current;
    if (!face) return true;
    try {
      const grey = grabFrame(videoRef.current);
      if (!grey) return false;
      const found = await face.detect(grey);
      if (!found) {
        presence.current = FIRST_PRESENCE;
        setState((current) => ({ ...current, present: false }));
      }
      return found;
    } catch {
      return true;
    }
  }, [videoRef]);

  return { ...state, confirm };
}

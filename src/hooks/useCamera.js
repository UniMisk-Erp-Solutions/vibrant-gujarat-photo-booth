import { useCallback, useEffect, useRef, useState } from 'react';
import {
  cameraErrorCode,
  isCameraSupported,
  requestCameraStream,
} from '../services/cameraService.js';
import { releaseSessionStream, trackSessionStream } from '../services/sessionResources.js';

// How long a started stream may take to show a picture, or stay frozen
const START_TIMEOUT_MS = 10000;
const MUTE_TIMEOUT_MS = 3000;

// Owns the camera for as long as the calling component is mounted. Attach
// `videoRef` to a <video muted playsInline>.
//
// status: 'starting' | 'ready' | 'error'
// error:  'denied' | 'unavailable' | 'failed' | 'interrupted' | 'unsupported'
export function useCamera() {
  const videoRef = useRef(null);
  const [camera, setCamera] = useState({ status: 'starting', error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const video = videoRef.current;
    let stream = null;
    let closed = false;
    let startTimer;
    let muteTimer;

    const close = () => {
      closed = true;
      clearTimeout(startTimer);
      clearTimeout(muteTimer);
      if (stream) releaseSessionStream(stream);
      stream = null;
      video.srcObject = null;
    };

    const fail = (error) => {
      if (closed) return;
      close();
      setCamera({ status: 'error', error });
    };

    const start = async () => {
      if (!isCameraSupported()) {
        fail('unsupported');
        return;
      }
      try {
        const granted = await requestCameraStream();
        // The visitor may have left while the permission prompt was open
        if (closed) {
          granted.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = trackSessionStream(granted);

        const [track] = stream.getVideoTracks();
        track.addEventListener('ended', () => fail('interrupted'));
        track.addEventListener('mute', () => {
          muteTimer = setTimeout(() => fail('interrupted'), MUTE_TIMEOUT_MS);
        });
        track.addEventListener('unmute', () => clearTimeout(muteTimer));

        startTimer = setTimeout(() => fail('failed'), START_TIMEOUT_MS);
        video.srcObject = stream;
        await video.play();
        if (closed) return;
        clearTimeout(startTimer);
        setCamera({ status: 'ready', error: null });
      } catch (error) {
        fail(cameraErrorCode(error));
      }
    };

    setCamera({ status: 'starting', error: null });
    start();
    return close;
  }, [attempt]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  return { videoRef, ...camera, retry };
}

import { useEffect, useRef, useState } from 'react';
import { CameraOff, RotateCcw, ScanFace } from 'lucide-react';
import { EVENT_CONFIG } from '../data/eventConfig.js';
import { useCamera } from '../hooks/useCamera.js';
import { useCountdown } from '../hooks/useCountdown.js';
import { useFaceCheck } from '../hooks/useFaceCheck.js';
import { useSessionHold } from '../hooks/useSessionHold.js';
import { useTranslation } from '../localization/LanguageContext.js';
import { capturePhoto } from '../services/cameraService.js';
import Button from './Button.jsx';
import Viewfinder from './Viewfinder.jsx';
import './LiveCamera.css';

// Time the word "Capture!" and the flash stay up before the photo is shown
const CAPTURE_PAUSE_MS = 250;
// The last look for a face may take this long on a slow tablet. A face was seen all through
// the countdown, so after this the photo is taken anyway instead of leaving the camera stuck.
const LAST_LOOK_MS = 800;

// Live preview, countdown and automatic capture. The countdown runs only while a
// face is in front of the camera, and the photo is taken only if one still is.
export default function LiveCamera({ templateName, onCapture }) {
  const { t } = useTranslation();
  const { videoRef, status, error, retry } = useCamera();
  const [captureFailed, setCaptureFailed] = useState(false);
  const [flash, setFlash] = useState(false);
  const cameraOn = status === 'ready' && !captureFailed;
  const face = useFaceCheck(videoRef, cameraOn);
  // If the face check cannot run on this device the booth carries on as before
  const ready = cameraOn && (face.status === 'unavailable' || face.present);
  const noFace = cameraOn && face.status === 'ready' && face.checked && !face.present;
  const count = useCountdown(ready, EVENT_CONFIG.camera.countdownSeconds);
  const onCaptureRef = useRef(onCapture);
  onCaptureRef.current = onCapture;
  const confirmFace = face.confirm;

  // No inactivity reset from the first number until the photo is stored
  useSessionHold(ready && count !== null, 'camera-countdown');

  const capturing = ready && count === 0;

  useEffect(() => {
    if (!capturing) return undefined;
    // Set if the visitor leaves first, so a late photo is never stored
    let cancelled = false;
    let timer;

    // One last look at the moment of the shot: no face, no photo
    Promise.race([confirmFace(), new Promise((resolve) => setTimeout(resolve, LAST_LOOK_MS, true))])
      .then((seen) => {
        if (cancelled || !seen) return null;
        setFlash(true);
        return capturePhoto(videoRef.current);
      })
      .then(
        (photo) => {
          if (!cancelled && photo) timer = setTimeout(() => onCaptureRef.current(photo), CAPTURE_PAUSE_MS);
        },
        () => {
          if (!cancelled) setCaptureFailed(true);
        },
      );

    return () => {
      cancelled = true;
      clearTimeout(timer);
      setFlash(false);
    };
  }, [capturing, confirmFace, videoRef]);

  const errorCode = captureFailed ? 'failed' : error;

  return (
    <section className={`live${cameraOn ? ' is-ready' : ''}`}>
      <video ref={videoRef} className="live__video" muted playsInline />
      <div className="live__shade" aria-hidden="true" />

      <p className="live__template">
        <span>{t('camera.chosen')}</span>
        <strong>{templateName}</strong>
      </p>

      <div className="live__stage">
        {!errorCode && <Viewfinder />}

        {status === 'starting' && !captureFailed && (
          <div className="live__message" role="status">
            <span className="live__spinner" aria-hidden="true" />
            <h1>{t('camera.starting')}</h1>
            <p>{t('camera.allow')}</p>
          </div>
        )}

        {errorCode && (
          <div className="live__message" role="alert">
            <CameraOff strokeWidth={1} aria-hidden="true" />
            <h1>{t('camera.errorTitle')}</h1>
            <p>{t(`camera.errors.${errorCode}`)}</p>
            <Button
              wide
              icon={RotateCcw}
              onClick={() => {
                setCaptureFailed(false);
                retry();
              }}
            >
              {t('camera.retry')}
            </Button>
          </div>
        )}

        {noFace && (
          <div className="live__message live__message--face" role="alert">
            <ScanFace strokeWidth={1} aria-hidden="true" />
            <h1>{t('camera.noFace.title')}</h1>
            <p>{t('camera.noFace.text')}</p>
          </div>
        )}

        {ready && count !== null && (
          <div className="live__countdown" aria-live="assertive">
            {/* The key restarts the animation on every number */}
            <span key={count} className={count > 0 ? 'live__number' : 'live__capture'}>
              {count > 0 ? count : t('camera.capture')}
            </span>
          </div>
        )}

        {/* From the shot until the next screen: the booth is plainly working, not stuck */}
        {capturing && (
          <div className="live__saving" role="status">
            <span className="live__spinner" aria-hidden="true" />
            <p>{t('camera.saving')}</p>
          </div>
        )}
      </div>

      <p className="live__hint">{ready && t('camera.lookAtCamera')}</p>

      {flash && <div className="live__flash" aria-hidden="true" />}
    </section>
  );
}

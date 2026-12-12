import { useEffect, useRef, useState } from 'react';
import { CameraOff, RotateCcw } from 'lucide-react';
import { EVENT_CONFIG } from '../data/eventConfig.js';
import { useCamera } from '../hooks/useCamera.js';
import { useCountdown } from '../hooks/useCountdown.js';
import { useSessionHold } from '../hooks/useSessionHold.js';
import { useTranslation } from '../localization/LanguageContext.js';
import { capturePhoto } from '../services/cameraService.js';
import Button from './Button.jsx';
import Viewfinder from './Viewfinder.jsx';
import './LiveCamera.css';

// Time the word "Capture!" and the flash stay up before the photo is shown
const CAPTURE_PAUSE_MS = 700;

// Live preview, countdown and automatic capture.
export default function LiveCamera({ templateName, onCapture }) {
  const { t } = useTranslation();
  const { videoRef, status, error, retry } = useCamera();
  const [captureFailed, setCaptureFailed] = useState(false);
  const ready = status === 'ready' && !captureFailed;
  const count = useCountdown(ready, EVENT_CONFIG.camera.countdownSeconds);
  const onCaptureRef = useRef(onCapture);
  onCaptureRef.current = onCapture;

  // No inactivity reset from the first number until the photo is stored
  useSessionHold(ready && count !== null, 'camera-countdown');

  const capturing = ready && count === 0;

  useEffect(() => {
    if (!capturing) return undefined;
    // Set if the visitor leaves first, so a late photo is never stored
    let cancelled = false;
    let timer;

    capturePhoto(videoRef.current).then(
      (photo) => {
        if (!cancelled) timer = setTimeout(() => onCaptureRef.current(photo), CAPTURE_PAUSE_MS);
      },
      () => {
        if (!cancelled) setCaptureFailed(true);
      },
    );

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [capturing, videoRef]);

  const errorCode = captureFailed ? 'failed' : error;

  return (
    <section className={`live${ready ? ' is-ready' : ''}`}>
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

        {ready && count !== null && (
          <div className="live__countdown" aria-live="assertive">
            {/* The key restarts the animation on every number */}
            <span key={count} className={count > 0 ? 'live__number' : 'live__capture'}>
              {count > 0 ? count : t('camera.capture')}
            </span>
          </div>
        )}
      </div>

      <p className="live__hint">{ready && t('camera.lookAtCamera')}</p>

      {capturing && <div className="live__flash" aria-hidden="true" />}
    </section>
  );
}

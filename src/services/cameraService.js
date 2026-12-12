// Thin wrapper around the browser camera (MediaDevices API).
import { EVENT_CONFIG } from '../data/eventConfig.js';

const ERROR_CODES = {
  NotAllowedError: 'denied',
  SecurityError: 'denied',
  NotFoundError: 'unavailable',
  OverconstrainedError: 'unavailable',
};

// Keys of `camera.errors` in the translations
export const cameraErrorCode = (error) => ERROR_CODES[error?.name] ?? 'failed';

// False on plain http:// addresses, where browsers hide the camera entirely
export const isCameraSupported = () => Boolean(navigator.mediaDevices?.getUserMedia);

export function requestCameraStream() {
  const { idealWidth, idealHeight } = EVENT_CONFIG.camera;

  // `ideal` values never fail: the camera gives the closest size it has
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: 'user',
      width: { ideal: idealWidth },
      height: { ideal: idealHeight },
    },
  });
}

// Copies the current video frame at the camera's own resolution. PNG is
// lossless, so nothing is degraded before the AI step.
export function capturePhoto(video) {
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const context = canvas.getContext('2d');

  if (EVENT_CONFIG.camera.mirrorSavedPhoto) {
    context.translate(canvas.width, 0);
    context.scale(-1, 1);
  }
  context.drawImage(video, 0, 0);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      const { width, height } = canvas;
      // Frees the pixel buffer without waiting for garbage collection
      canvas.width = 0;
      canvas.height = 0;
      if (blob) resolve({ blob, width, height });
      else reject(new Error('The photo could not be saved'));
    }, 'image/png');
  });
}

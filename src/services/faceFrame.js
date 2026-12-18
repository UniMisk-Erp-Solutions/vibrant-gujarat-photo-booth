import { toGrey } from './faceDetector.js';

// Size of the small grey picture the face check looks at
export const FRAME = { width: 128, height: 192 };

let canvas = null;

// A small grey copy of the part of the camera image that will be saved: the same
// centre 2:3 crop as capturePhoto, so a face is only "seen" if it will be in the photo.
export function grabFrame(video) {
  if (!video.videoWidth || !video.videoHeight) return null;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = FRAME.width;
    canvas.height = FRAME.height;
  }
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const cropWidth = Math.min(video.videoWidth, Math.round((video.videoHeight * 2) / 3));
  const left = Math.round((video.videoWidth - cropWidth) / 2);
  context.drawImage(video, left, 0, cropWidth, video.videoHeight, 0, 0, FRAME.width, FRAME.height);
  const { data } = context.getImageData(0, 0, FRAME.width, FRAME.height);
  return toGrey(data, FRAME.width * FRAME.height);
}

// Frees the small canvas when the camera screen closes
export function releaseFrame() {
  if (canvas) {
    canvas.width = 0;
    canvas.height = 0;
  }
  canvas = null;
}

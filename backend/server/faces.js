// Checks that a visitor's photograph shows at least one human face.
//
// A paid portrait of an empty camera view would invent a stranger, so the photo is
// checked before anything is sent to the AI provider. The check runs on this
// computer with OpenCV's face detectors (OpenCV.js, the same Haar cascades as
// before); the photo is not sent anywhere and not stored.
//
// It is deliberately lenient, because turning away a real visitor is worse than
// letting a poor photo through: it accepts small faces, which suits groups, and uses
// two detectors so that one missing a face does not turn a visitor away. It is not a
// guarantee: a very dark, blurred or heavily covered face may be missed, and a poster
// or a picture of a face on a screen may pass.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

import sharp from 'sharp';

import { SERVER_DIR } from './config.js';

// [file, neighbours]: more neighbours means fewer false alarms. Tuned on empty rooms,
// scenery and group photographs.
const CASCADES = [
  ['haarcascade_frontalface_default.xml', 6],
  ['haarcascade_frontalface_alt2.xml', 4],
];
const WORKING_LONG_EDGE = 960; // detection is faster, and small faces still show, at this size

let loading;

async function opencv() {
  loading ??= (async () => {
    const require = createRequire(import.meta.url);
    let cv = require('@techstark/opencv-js');
    if (cv instanceof Promise) cv = await cv;
    else if (!cv.Mat) await new Promise((resolve) => (cv.onRuntimeInitialized = resolve));
    const detectors = CASCADES.map(([name, neighbours]) => {
      cv.FS_createDataFile('/', name, readFileSync(join(SERVER_DIR, 'assets', name)), true, false, false);
      const detector = new cv.CascadeClassifier();
      if (!detector.load(name) || detector.empty()) throw new Error(`face detector missing: ${name}`);
      return [detector, neighbours];
    });
    return { cv, detectors };
  })();
  return loading;
}

/** Warms the detector up, so the first visitor does not wait for it. */
export const prepareFaceCheck = () => opencv().then(() => undefined);

export async function hasFace(photo) {
  const { cv, detectors } = await opencv();
  const { data, info } = await sharp(photo)
    .rotate()
    .resize(WORKING_LONG_EDGE, WORKING_LONG_EDGE, { fit: 'inside', withoutEnlargement: true })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const gray = new cv.Mat(info.height, info.width, cv.CV_8UC1);
  const equalized = new cv.Mat();
  const faces = new cv.RectVector();
  try {
    gray.data.set(data);
    cv.equalizeHist(gray, equalized);
    const smallest = Math.max(24, Math.floor(Math.min(info.width, info.height) / 20));
    for (const [detector, neighbours] of detectors) {
      detector.detectMultiScale(equalized, faces, 1.1, neighbours, 0, new cv.Size(smallest, smallest));
      if (faces.size() > 0) return true;
    }
    return false;
  } finally {
    gray.delete();
    equalized.delete();
    faces.delete();
  }
}

// Runs the face check away from the page, so a weak tablet's screen stays smooth.
// Receives { id, grey } (a grey picture of FRAME size) and answers { id, found }.
import { createFaceDetector } from './faceDetector.js';
import cascade from './faceCascade.json';
import { FRAME } from './faceFrame.js';

const detect = createFaceDetector(cascade, FRAME.width, FRAME.height);

self.onmessage = ({ data }) => {
  try {
    self.postMessage({ id: data.id, found: detect(data.grey).length > 0 });
  } catch {
    self.postMessage({ id: data.id, error: true });
  }
};

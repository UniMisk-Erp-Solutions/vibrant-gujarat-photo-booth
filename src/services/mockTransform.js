// The on-tablet stand-in for the AI: waits, then returns a copy of the photo with
// a warm tint and a frame. The original photo is not changed and nothing is sent.
// Used when VITE_AI_MODE is "mock" (the default); "api" uses aiClient.js instead.
import { EVENT_CONFIG } from '../data/eventConfig.js';
import { OUTPUT, outputFrame } from './outputFormat.js';

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop);
      resolve();
    }, ms);
    if (signal.aborted) stop();
    else signal.addEventListener('abort', stop, { once: true });
  });
}

export async function renderPlaceholderResult(photo, signal) {
  const { mockDelayMs, mockFailure } = EVENT_CONFIG.processing;
  await wait(mockDelayMs, signal);
  if (mockFailure) throw new Error('Mock failure requested in eventConfig.js');

  const image = await createImageBitmap(photo.blob);
  const { sx, sy, sw, sh, width, height } = outputFrame(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);
  image.close();

  context.globalCompositeOperation = 'soft-light';
  context.fillStyle = '#b96545';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.globalCompositeOperation = 'source-over';

  const edge = Math.round(Math.min(canvas.width, canvas.height) * 0.035);
  context.lineWidth = edge;
  context.strokeStyle = '#244a3b';
  context.strokeRect(edge / 2, edge / 2, canvas.width - edge, canvas.height - edge);
  context.lineWidth = Math.max(2, edge / 6);
  context.strokeStyle = '#e9ddc9';
  context.strokeRect(edge * 1.4, edge * 1.4, canvas.width - edge * 2.8, canvas.height - edge * 2.8);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, OUTPUT.type));
  canvas.width = 0;
  canvas.height = 0;
  if (!blob) throw new Error('The placeholder result could not be saved');
  return { blob, isPlaceholder: true };
}

// Talks to the Python backend: start a generation, poll it, fetch the image.
// Only the photograph, the template ID, the experience (single, duo or family) and the number of people are sent; prompts
// live on the server.
import { API_BASE_URL } from './apiConfig.js';
import { OUTPUT } from './outputFormat.js';
import { onSessionEnd } from './sessionResources.js';
import { visitId } from './visit.js';

export const POLL_MS = 2000;
// Status checks that may fail in a row, such as a brief Wi-Fi drop
const MAX_POLL_FAILURES = 3;

// `code` is a key of `processing.errors` in the translations
export class AiError extends Error {
  constructor(code) {
    super(`AI request ${code}`);
    this.code = code;
  }
}

const SERVER_CODES = ['limit', 'unavailable', 'used'];
// Answered 422 when the photograph shows nobody; nothing was paid for
const NO_FACE = 'no_face';

// One ID per photo and template, so "Try Again" asks for the same generation
// instead of paying for a new one
const requestIds = new WeakMap();

function requestIdFor(blob, ...choices) {
  const byChoice = requestIds.get(blob) ?? new Map();
  requestIds.set(blob, byChoice);
  const key = choices.join('/');
  if (!byChoice.has(key)) byChoice.set(key, crypto.randomUUID());
  return byChoice.get(key);
}

// Which message the visitor sees. The dev server, and a proxy such as Caddy,
// answer 502 to 504 with no code of ours when the backend behind them is down.
function errorCode(status, code) {
  if (status === 401) return 'unpaired';
  if (code === NO_FACE) return 'noFace';
  if (SERVER_CODES.includes(code)) return code;
  if (!code && status === 504) return 'timeout';
  if (!code && (status === 502 || status === 503)) return 'offline';
  return 'failed';
}

async function call(path, options) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api${path}`, { cache: 'no-store', ...options });
  } catch (error) {
    // Cancelled by the app: not the network's fault
    if (options.signal?.aborted) throw error;
    throw new AiError('offline');
  }
  if (response.ok) return response;
  const body = await response.json().catch(() => null);
  throw new AiError(errorCode(response.status, body?.detail?.code));
}

// Asks the server to forget the result when the visit ends
function discardAtSessionEnd(jobId) {
  onSessionEnd(() => {
    fetch(`${API_BASE_URL}/api/generations/${jobId}`, { method: 'DELETE', keepalive: true }).catch(
      () => {},
    );
  });
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop);
      resolve();
    }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
}

// Resolves to { blob, isPlaceholder, jobId, templateId }. The template is the one
// the server used: a second request in one visit gets the first portrait.
export async function requestAiPortrait({ photo, templateId, experience, people, signal }) {
  // Cancelling does not stop a generation already started: asking again with the
  // same request ID picks it up
  const started = await call('/generations', {
    method: 'POST',
    headers: {
      'Content-Type': photo.blob.type || 'image/png',
      'X-Template-Id': templateId,
      'X-Experience': experience,
      ...(people && { 'X-People-Count': String(people) }),
      'X-Request-Id': requestIdFor(photo.blob, templateId, experience, people),
      'X-Session-Id': visitId(),
    },
    body: photo.blob,
    signal,
  });
  let job = await started.json();
  discardAtSessionEnd(job.id);

  let failures = 0;
  while (job.status === 'processing') {
    await sleep(POLL_MS, signal);
    try {
      job = await (await call(`/generations/${job.id}`, { signal })).json();
      failures = 0;
    } catch (error) {
      failures += 1;
      if (signal.aborted || failures >= MAX_POLL_FAILURES) throw error;
    }
  }

  if (job.status !== 'succeeded') {
    if (job.error === 'timeout') throw new AiError('timeout');
    // A real generation that failed is the AI provider's; a demo one is ours
    throw new AiError(job.placeholder === false ? 'provider' : 'failed');
  }
  const image = await call(`/generations/${job.id}/image`, { signal });
  const blob = await image.blob();
  if (blob.type !== OUTPUT.type) throw new AiError('failed');
  // Only an explicit "not a placeholder" counts as an AI portrait
  return {
    blob,
    isPlaceholder: job.placeholder !== false,
    jobId: job.id,
    templateId: job.template ?? templateId,
  };
}

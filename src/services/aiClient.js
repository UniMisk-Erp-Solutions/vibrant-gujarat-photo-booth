// Talks to the Python backend: start a generation, poll it, fetch the image.
// Only the photograph and the template ID are sent; prompts live on the server.
import { API_BASE_URL } from './apiConfig.js';
import { OUTPUT } from './outputFormat.js';
import { onSessionEnd } from './sessionResources.js';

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

const SERVER_CODES = ['limit', 'unavailable'];

// One ID per photo and template, so "Try Again" asks for the same generation
// instead of paying for a new one
const requestIds = new WeakMap();

function requestIdFor(blob, templateId) {
  const byTemplate = requestIds.get(blob) ?? new Map();
  requestIds.set(blob, byTemplate);
  if (!byTemplate.has(templateId)) byTemplate.set(templateId, crypto.randomUUID());
  return byTemplate.get(templateId);
}

async function call(path, options) {
  const response = await fetch(`${API_BASE_URL}/api${path}`, { cache: 'no-store', ...options });
  if (response.ok) return response;
  const body = await response.json().catch(() => null);
  const code = body?.detail?.code;
  throw new AiError(SERVER_CODES.includes(code) ? code : 'failed');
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

// Resolves to { blob, isPlaceholder }
export async function requestAiPortrait({ photo, templateId, signal }) {
  // Cancelling does not stop a generation already started: asking again with the
  // same request ID picks it up
  const started = await call('/generations', {
    method: 'POST',
    headers: {
      'Content-Type': photo.blob.type || 'image/png',
      'X-Template-Id': templateId,
      'X-Request-Id': requestIdFor(photo.blob, templateId),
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
    throw new AiError(job.error === 'timeout' ? 'timeout' : 'failed');
  }
  const image = await call(`/generations/${job.id}/image`, { signal });
  const blob = await image.blob();
  if (blob.type !== OUTPUT.type) throw new AiError('failed');
  return { blob, isPlaceholder: job.placeholder };
}

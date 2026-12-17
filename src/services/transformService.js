// The only place the screens use for the AI transformation. They call
// transformPhoto() and do not know whether the answer comes from the on-tablet
// mock or from the Python backend (VITE_AI_MODE).
import { EVENT_CONFIG } from '../data/eventConfig.js';
import { requestAiPortrait } from './aiClient.js';
import { AI_MODE } from './apiConfig.js';
import { renderPlaceholderResult } from './mockTransform.js';

// `code` is a key of `processing.errors` in the translations
export class TransformError extends Error {
  constructor(code, cause) {
    super(`Transformation ${code}`, { cause });
    this.code = code;
  }
}

function requestTransformation({ photo, templateId, experience, people, signal }) {
  if (AI_MODE === 'api') return requestAiPortrait({ photo, templateId, experience, people, signal });
  return renderPlaceholderResult(photo, signal);
}

// Resolves to { blob, templateId, isPlaceholder, jobId? }. Rejects with TransformError,
// including when the time limit passes, so the kiosk can never wait for ever.
export async function transformPhoto({ photo, templateId, experience, people, signal }) {
  // Combined by hand: AbortSignal.any is missing from older Android WebViews
  const controller = new AbortController();
  const cancel = () => controller.abort();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    cancel();
  }, EVENT_CONFIG.processing.timeoutMs);
  if (signal.aborted) cancel();
  else signal.addEventListener('abort', cancel, { once: true });

  try {
    const result = await requestTransformation({ photo, templateId, experience, people, signal: controller.signal });
    return { templateId, ...result };
  } catch (error) {
    throw new TransformError(timedOut ? 'timeout' : (error?.code ?? 'failed'), error);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

// The only place that talks to the AI backend. The screens call transformPhoto()
// and do not know whether the answer comes from the mock or the Python API.
//
// To connect the real API, replace the body of requestTransformation(), e.g.:
//
//   const form = new FormData();
//   form.append('photo', photo.blob, 'photo.png');
//   form.append('template_id', templateId);
//   const response = await fetch(`${API_BASE_URL}/transform`, { method: 'POST', body: form, signal });
//   if (!response.ok) throw new Error(`Transformation failed: ${response.status}`);
//   return { blob: await response.blob(), isPlaceholder: false };
import { EVENT_CONFIG } from '../data/eventConfig.js';
import { renderPlaceholderResult } from './mockTransform.js';

// `code` is a key of `processing.errors` in the translations
export class TransformError extends Error {
  constructor(code, cause) {
    super(`Transformation ${code}`, { cause });
    this.code = code;
  }
}

function requestTransformation({ photo, signal }) {
  return renderPlaceholderResult(photo, signal);
}

// Resolves to { blob, templateId, isPlaceholder }. Rejects with TransformError,
// including when the time limit passes, so the kiosk can never wait for ever.
export async function transformPhoto({ photo, templateId, signal }) {
  const limit = AbortSignal.timeout(EVENT_CONFIG.processing.timeoutMs);
  const combined = AbortSignal.any([signal, limit]);

  try {
    const result = await requestTransformation({ photo, templateId, signal: combined });
    return { ...result, templateId };
  } catch (error) {
    throw new TransformError(limit.aborted ? 'timeout' : 'failed', error);
  }
}

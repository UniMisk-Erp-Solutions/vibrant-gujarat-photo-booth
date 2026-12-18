// Client for WaveSpeedAI, model bytedance/seedream-v5.5/edit (portable: Web APIs only).
//
// Errors raised here carry a short code only. Response bodies, URLs and fetch
// exception texts are never put in them, because they can reach the logs.
import * as output from './output.js';
import { toBase64 } from './util.js';

export const API = 'https://api.wavespeed.ai/api/v3';
export const MODEL = 'bytedance/seedream-v5.5/edit';
export const MAX_RESULT_BYTES = 40 * 1024 * 1024;
const FAILED_STATUSES = ['failed', 'cancelled', 'timeout', 'deleted'];
const TIMEOUT_MS = 30_000;

export class ProviderError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
// The request never reached WaveSpeed, so nothing can have been charged
export class NotSent extends ProviderError {}
// WaveSpeed refused the request
export class Rejected extends ProviderError {}
// The request may have been accepted. It must not be sent again.
export class Uncertain extends ProviderError {}

export function buildPayload(prompt, photo, mediaType = 'image/jpeg') {
  return {
    prompt,
    images: [`data:${mediaType};base64,${toBase64(photo)}`],
    resolution: output.RESOLUTION,
    aspect_ratio: output.ASPECT_RATIO,
    output_format: output.FORMAT,
  };
}

/** The last gate before money is spent: exactly the fixed output, or nothing. */
export function checkPayload(payload) {
  const fixed = { resolution: output.RESOLUTION, aspect_ratio: output.ASPECT_RATIO, output_format: output.FORMAT };
  const allowed = new Set([...Object.keys(fixed), 'prompt', 'images']);
  const unexpected = Object.keys(payload).some((key) => !allowed.has(key));
  if (unexpected || Object.entries(fixed).some(([k, v]) => payload[k] !== v) || payload.images?.length !== 1) {
    throw new NotSent('unsupported_settings');
  }
}

// A failure before any connection was made (DNS or connect), so nothing can have been sent
const neverConnected = (error) => /dns error|failed to lookup|tcp connect error|connection refused/i.test(String(error?.message ?? ''));

export class WaveSpeedClient {
  #apiKey;
  #fetch;

  constructor(apiKey, fetchImpl = globalThis.fetch) {
    this.#apiKey = apiKey;
    this.#fetch = fetchImpl;
  }

  #headers() {
    return { Authorization: `Bearer ${this.#apiKey}` };
  }

  /** Starts one paid generation. Never retried. */
  async submit(prompt, photo, mediaType, signal) {
    const payload = buildPayload(prompt, photo, mediaType);
    checkPayload(payload);
    let response;
    try {
      response = await this.#fetch(`${API}/${MODEL}`, {
        method: 'POST',
        headers: { ...this.#headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.any([AbortSignal.timeout(TIMEOUT_MS), ...(signal ? [signal] : [])]),
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      if (neverConnected(error)) throw new NotSent('unreachable');
      throw new Uncertain('no_response');
    }

    if (response.status >= 400 && response.status < 500) throw new Rejected(`http_${response.status}`);
    if (response.status !== 200) throw new Uncertain(`http_${response.status}`);
    let taskId;
    try {
      taskId = (await response.json()).data.id;
    } catch {
      throw new Uncertain('bad_response');
    }
    if (typeof taskId !== 'string' || !/^[A-Za-z0-9]+$/.test(taskId.replaceAll('-', '').replaceAll('_', ''))) {
      throw new Uncertain('bad_response');
    }
    return taskId;
  }

  /** The output URL when finished, null while running. Free to repeat. */
  async poll(taskId, signal) {
    let data;
    let status;
    try {
      const response = await this.#fetch(`${API}/predictions/${taskId}/result`, {
        headers: this.#headers(),
        signal: AbortSignal.any([AbortSignal.timeout(TIMEOUT_MS), ...(signal ? [signal] : [])]),
      });
      if (!response.ok) throw new Error('status');
      data = (await response.json()).data;
      status = data.status;
      if (status === undefined) throw new Error('shape');
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new ProviderError('poll_failed');
    }

    if (FAILED_STATUSES.includes(status)) throw new Rejected(`task_${status}`);
    if (status !== 'completed') return null;
    const outputs = data.outputs || [];
    if (!outputs.length || typeof outputs[0] !== 'string') throw new Rejected('no_output');
    // Exactly one output is used per visitor request
    return outputs[0];
  }

  async download(url, signal) {
    // The output host gets no API key
    let scheme;
    try {
      scheme = new URL(url).protocol;
    } catch {
      scheme = '';
    }
    if (scheme !== 'https:') throw new ProviderError('bad_output_url');
    const chunks = [];
    let size = 0;
    try {
      const response = await this.#fetch(url, { signal: AbortSignal.any([AbortSignal.timeout(TIMEOUT_MS * 2), ...(signal ? [signal] : [])]) });
      if (!response.ok) throw new Error('status');
      const reader = response.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > MAX_RESULT_BYTES) throw new ProviderError('output_too_large');
        chunks.push(value);
      }
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      if (signal?.aborted) throw error;
      throw new ProviderError('download_failed');
    }
    const out = new Uint8Array(size);
    let at = 0;
    for (const chunk of chunks) {
      out.set(chunk, at);
      at += chunk.length;
    }
    return out;
  }
}

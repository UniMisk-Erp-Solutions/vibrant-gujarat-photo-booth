// Client for WaveSpeedAI, model bytedance/seedream-v5.5/edit.
//
// Errors raised here carry a short code only. Response bodies, URLs and fetch
// exception texts are never put in them, because they can reach the logs.
import * as output from './output.js';

export const API = 'https://api.wavespeed.ai/api/v3';
export const MODEL = 'bytedance/seedream-v5.5/edit';
export const MAX_RESULT_BYTES = 40 * 1024 * 1024;
const FAILED_STATUSES = ['failed', 'cancelled', 'timeout', 'deleted'];
const TIMEOUT_MS = 30_000;
// Errors that mean the connection was never made, so nothing can have been sent
const NEVER_CONNECTED = ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT'];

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

export function buildPayload(prompt, photoJpeg) {
  return {
    prompt,
    images: [`data:image/jpeg;base64,${photoJpeg.toString('base64')}`],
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

export class WaveSpeedClient {
  #apiKey; // a Secret
  #fetch;

  constructor(apiKey, fetchImpl = globalThis.fetch) {
    this.#apiKey = apiKey;
    this.#fetch = fetchImpl;
  }

  #headers() {
    return { Authorization: `Bearer ${this.#apiKey.reveal()}` };
  }

  /** Starts one paid generation. Never retried. */
  async submit(prompt, photoJpeg, signal) {
    const payload = buildPayload(prompt, photoJpeg);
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
      const code = error?.cause?.code ?? error?.code;
      if (NEVER_CONNECTED.includes(code)) throw new NotSent('unreachable');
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
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > MAX_RESULT_BYTES) throw new ProviderError('output_too_large');
        chunks.push(Buffer.from(chunk));
      }
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      if (signal?.aborted) throw error;
      throw new ProviderError('download_failed');
    }
    return Buffer.concat(chunks);
  }

  async close() {}
}

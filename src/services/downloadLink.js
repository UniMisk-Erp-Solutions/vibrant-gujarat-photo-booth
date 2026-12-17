// Asks the backend for a temporary download address and its QR code. The address
// belongs to the visitor, so it is not kept here.
import { API_BASE_URL } from './apiConfig.js';

const TIMEOUT_MS = 15000;

// `code` is 'not_configured' when the booth has no public address
export class LinkError extends Error {
  constructor(code) {
    super(`Download link ${code}`);
    this.code = code;
  }
}

// Resolves to { url, qr, minutes }
export async function createDownloadLink(jobId, language, signal) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const timer = setTimeout(cancel, TIMEOUT_MS);
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    const response = await fetch(
      `${API_BASE_URL}/api/generations/${jobId}/link?lang=${language}`,
      { method: 'POST', cache: 'no-store', signal: controller.signal },
    );
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      throw new LinkError(body?.detail?.code === 'not_configured' ? 'not_configured' : 'failed');
    }
    return { url: body.url, qr: body.qr, minutes: Math.max(1, Math.round(body.expires_in / 60)) };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

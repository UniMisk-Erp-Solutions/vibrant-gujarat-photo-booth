// Small helpers that run the same in Deno (Supabase Edge Functions) and Node (the tests):
// Web APIs only, no Node modules.
const encoder = new TextEncoder();

export const toBytes = (value) => (typeof value === 'string' ? encoder.encode(value) : value);

export function toHex(bytes) {
  let out = '';
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0');
  return out;
}

export function toBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export const toBase64Url = (bytes) => toBase64(bytes).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

export async function sha256Hex(...parts) {
  const chunks = parts.map(toBytes);
  const joined = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    joined.set(chunk, at);
    at += chunk.length;
  }
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', joined)));
}

export async function hmac(key, message) {
  const imported = await crypto.subtle.importKey('raw', toBytes(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', imported, toBytes(message)));
}

export const hmacHex = async (key, message) => toHex(await hmac(key, message));

// Compares two strings without stopping at the first difference
export function sameText(a, b) {
  const left = toBytes(String(a));
  const right = toBytes(String(b));
  let diff = left.length ^ right.length;
  for (let i = 0; i < Math.max(left.length, right.length); i++) diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  return diff === 0;
}

export const randomId = (bytes = 24) => toBase64Url(crypto.getRandomValues(new Uint8Array(bytes)));
export const nowSeconds = () => Date.now() / 1000;

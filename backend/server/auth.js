// Which devices may use the booth.
//
// Staff pair a tablet once: they open /api/pair on it and enter the pairing code
// (KIOSK_TOKEN in backend/.env). The tablet then holds an HttpOnly, Secure cookie
// that the kiosk's requests carry by themselves, so neither the code nor the cookie
// is ever in the React app. Changing the code unpairs every device.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const COOKIE = 'kiosk';
export const COOKIE_SECONDS = 90 * 24 * 60 * 60;
export const MIN_TOKEN_LENGTH = 32;
// Wrong or right, this many pairing attempts per minute in all
export const ATTEMPTS_PER_MINUTE = 5;

// Derived from the code, so the code itself is never stored on the device
export const cookieValue = (token) =>
  createHmac('sha256', token).update('vibrant-gujarat-kiosk-v1').digest('hex');

function same(a, b) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export const isPaired = (cookie, token) => Boolean(cookie) && same(cookie, cookieValue(token));
export const codeMatches = (entered, token) => same(entered, token);

export class Attempts {
  #times = [];
  allow(now = performance.now() / 1000) {
    this.#times = this.#times.filter((t) => t > now - 60);
    if (this.#times.length >= ATTEMPTS_PER_MINUTE) return false;
    this.#times.push(now);
    return true;
  }
}

export function readCookies(header = '') {
  const cookies = {};
  for (const part of header.split(';')) {
    const at = part.indexOf('=');
    if (at > 0) cookies[part.slice(0, at).trim()] = part.slice(at + 1).trim();
  }
  return cookies;
}

export const pairPage = (message) => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pair this tablet</title>
<body style="font:1.2rem system-ui;max-width:28rem;margin:3rem auto;padding:0 1rem">
<h1>Pair this tablet</h1>
<p>${message}</p>
<form method="post" action="/api/pair">
<p><input name="code" type="password" autocomplete="off" required style="font:inherit;width:100%"></p>
<p><button style="font:inherit;padding:.6rem 1.5rem">Pair</button></p>
</form>
`;

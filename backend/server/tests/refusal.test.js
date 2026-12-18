import http from 'node:http';
import { describe, expect, it } from 'vitest';

import { makeBooth } from './helpers.js';

// What the dev proxy and a hosting rewrite do: send a large upload with
// `Connection: close` and wait for the answer. If the API answered and hung up
// before the upload ended, the proxy saw a reset and told the tablet "bad gateway".
function upload(booth, { bytes, headers = {} }) {
  return new Promise((resolve, reject) => {
    const request = http.request(
      booth.base + '/api/generations',
      { method: 'POST', headers: { Connection: 'close', 'Content-Type': 'image/png', ...headers } },
      (response) => {
        let text = '';
        response.on('data', (chunk) => (text += chunk));
        response.on('end', () => resolve({ status: response.statusCode, text }));
      },
    );
    request.on('error', reject);
    request.end(Buffer.alloc(bytes, 7));
  });
}

describe('refusing a large upload early', () => {
  it('says "not paired" when the tablet is not paired, however big the photo is', async () => {
    const booth = await makeBooth({ paired: false });
    const answer = await upload(booth, { bytes: 3_000_000 });
    expect(answer.status).toBe(401);
    expect(JSON.parse(answer.text).detail.code).toBe('unavailable');
  });

  it('says what is wrong with the request, however big the photo is', async () => {
    const booth = await makeBooth();
    const answer = await upload(booth, {
      bytes: 3_000_000,
      headers: { cookie: booth.cookie, 'X-Template-Id': 'nonsense', 'X-Experience': 'single', 'X-Request-Id': 'request-0000000001' },
    });
    expect(answer.status).toBe(422);
    expect(JSON.parse(answer.text).detail.code).toBe('unknown_template');
  });
});

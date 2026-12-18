import { describe, expect, it } from 'vitest';
import sharp from 'sharp';

import { Ledger } from '../ledger.js';
import { ANIMAL_FOLDERS } from '../variations.js';
import { FAKE_KEY, FakeWaveSpeed, MODEL, PAIRING_CODE, finish, makeBooth, makePhoto, start } from './helpers.js';

const detail = async (response) => (await response.json()).detail.code;

describe('generation', () => {
  it('is off by default and refuses a provider without the switch', async () => {
    const booth = await makeBooth({ paid: true, paidGenerationEnabled: false });
    const response = await start(booth);
    expect(response.status).toBe(503);
    expect(booth.fake.submits).toHaveLength(0);
  });

  it('makes one portrait: fixed output, the photo as a small JPEG, then a PNG back', async () => {
    const booth = await makeBooth();
    const created = await start(booth);
    expect(created.status).toBe(202);
    const job = await finish(booth, (await created.json()).id);
    expect(job.status).toBe('succeeded');
    expect(job.placeholder).toBe(false);

    expect(booth.fake.submits).toHaveLength(1);
    const { body, headers, url } = booth.fake.submits[0];
    expect(url).toContain(MODEL);
    expect(headers.Authorization).toBe(`Bearer ${FAKE_KEY}`);
    expect(body).toMatchObject({ resolution: '1k', aspect_ratio: '2:3', output_format: 'png' });
    expect(body.images).toHaveLength(1);
    expect(body.images[0].startsWith('data:image/jpeg;base64,')).toBe(true);

    const image = await booth.get(`/api/generations/${job.id}/image`);
    expect(image.headers.get('content-type')).toBe('image/png');
    expect(image.headers.get('cache-control')).toBe('no-store');
    const meta = await sharp(Buffer.from(await image.arrayBuffer())).metadata();
    expect([meta.width, meta.height]).toEqual([836, 1254]);
  });

  it('resizes the photo and strips its metadata', async () => {
    const booth = await makeBooth();
    const photo = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#223344' } })
      .jpeg()
      .withExif({ IFD0: { Copyright: 'SECRET-OWNER' } })
      .toBuffer();
    const created = await start(booth, { photo, headers: undefined, 'Content-Type': 'image/jpeg' });
    await finish(booth, (await created.json()).id);
    const sent = Buffer.from(booth.fake.submits[0].body.images[0].split(',')[1], 'base64');
    const meta = await sharp(sent).metadata();
    expect(Math.max(meta.width, meta.height)).toBe(2048);
    expect(meta.exif).toBeUndefined();
    expect(sent.includes(Buffer.from('SECRET-OWNER'))).toBe(false);
  });

  it('charges a repeated request once', async () => {
    const booth = await makeBooth();
    const photo = await makePhoto();
    const first = await (await start(booth, { photo, session: 'visit-repeat-0000001' })).json();
    const again = await (await start(booth, { photo, session: 'visit-repeat-0000001' })).json();
    await finish(booth, first.id);
    expect(again.id).toBe(first.id);
    expect(booth.fake.submits).toHaveLength(1);
  });

  it('never reuses a request ID for another photo', async () => {
    const booth = await makeBooth();
    expect((await start(booth, { photo: await makePhoto({ color: '#111111' }) })).status).toBe(202);
    const other = await start(booth, { photo: await makePhoto({ color: '#eeeeee' }) });
    expect(other.status).toBe(409);
    expect(await detail(other)).toBe('request_conflict');
  });

  it('collects a discarded result again without paying', async () => {
    const booth = await makeBooth();
    const photo = await makePhoto();
    const first = await (await start(booth, { photo, session: 'visit-discard-000001' })).json();
    await finish(booth, first.id);
    expect((await booth.delete(`/api/generations/${first.id}`)).status).toBe(204);
    const second = await (await start(booth, { photo, requestId: 'request-0000000002', session: 'visit-discard-000002' })).json();
    expect((await finish(booth, second.id)).status).toBe('succeeded');
    expect(booth.fake.submits).toHaveLength(1);
  });

  it('never resends a request that may already have been accepted', async () => {
    const booth = await makeBooth();
    booth.fake.submitResponse = new Error('socket hang up');
    const photo = await makePhoto();
    const first = await (await start(booth, { photo, session: 'visit-uncertain-0001' })).json();
    expect((await finish(booth, first.id)).status).toBe('failed');
    const again = await start(booth, { photo, requestId: 'request-0000000002', session: 'visit-uncertain-0002' });
    expect(again.status).toBe(429);
    expect(booth.fake.submits).toHaveLength(1);
  });

  it('answers a timeout when the provider takes too long', async () => {
    const booth = await makeBooth({ jobTimeoutSeconds: 0.2 });
    booth.fake.statuses = ['processing'];
    const created = await (await start(booth)).json();
    expect((await finish(booth, created.id)).error).toBe('timeout');
  });

  it('refuses a result that is not 2:3 and does not buy it again', async () => {
    const booth = await makeBooth();
    booth.fake.output = await makePhoto({ width: 1000, height: 1000 });
    const photo = await makePhoto();
    const created = await (await start(booth, { photo, session: 'visit-wrong-0000001' })).json();
    expect((await finish(booth, created.id)).status).toBe('failed');
    const again = await start(booth, { photo, requestId: 'request-0000000002', session: 'visit-wrong-0000002' });
    expect(again.status).toBe(429);
    expect(booth.fake.submits).toHaveLength(1);
  });

  it('never contacts the provider in mock mode, and says it is a sample', async () => {
    const booth = await makeBooth({ paid: false });
    const created = await (await start(booth)).json();
    const job = await finish(booth, created.id);
    expect(job.status).toBe('succeeded');
    expect(job.placeholder).toBe(true);
    expect(booth.fake.submits).toHaveLength(0);
    const meta = await sharp(Buffer.from(await (await booth.get(`/api/generations/${job.id}/image`)).arrayBuffer())).metadata();
    expect(meta.format).toBe('png');
    expect(Math.abs(meta.width / meta.height - 2 / 3)).toBeLessThan(0.01);
    expect(meta.width).toBeLessThanOrEqual(836);
  });

  it('reports the fixed output and does not reveal the key', async () => {
    const booth = await makeBooth();
    const health = await (await booth.get('/api/health')).json();
    expect(health.output).toEqual({ resolution: '1k', aspect_ratio: '2:3', format: 'png', count: 1 });
    expect(health.paid_generation).toBe(true);
    const everything = JSON.stringify(health) + (await (await start(booth, { template: 'nope' })).text());
    expect(everything).not.toContain(FAKE_KEY);
    expect(everything).not.toContain(PAIRING_CODE);
  });
});

describe('spending limits', () => {
  it('limits the attempts on one photo', async () => {
    const booth = await makeBooth({ maxAttemptsPerPhoto: 1 });
    const photo = await makePhoto();
    await finish(booth, (await (await start(booth, { photo, session: 'visit-photo-0000001' })).json()).id);
    const again = await start(booth, { photo, requestId: 'request-0000000002', session: 'visit-photo-0000002' });
    // The same photo already succeeded, so it is collected, not bought
    expect(again.status === 202 || again.status === 429).toBe(true);
    expect(booth.fake.submits).toHaveLength(1);
  });

  it('applies a daily limit, and keeps it across a restart', async () => {
    const first = await makeBooth({ dailyGenerationLimit: 1 });
    await finish(first, (await (await start(first)).json()).id);
    const log = new Ledger(first.settings.databasePath);
    expect(await log.rows()).toHaveLength(1);
    log.close();
    const second = await makeBooth({ dailyGenerationLimit: 1, databasePath: first.settings.databasePath });
    const refused = await start(second, { photo: await makePhoto({ color: '#abcdef' }), requestId: 'request-0000000009' });
    expect(refused.status).toBe(429);
    expect(second.fake.submits).toHaveLength(0);
  });

  it('blocks all spending with a daily limit of zero', async () => {
    const booth = await makeBooth({ dailyGenerationLimit: 0 });
    expect((await start(booth)).status).toBe(429);
    expect(booth.fake.submits).toHaveLength(0);
  });

  it('limits portraits per minute', async () => {
    const booth = await makeBooth({ perMinuteLimit: 1 });
    expect((await start(booth, { photo: await makePhoto({ color: '#101010' }), requestId: 'request-0000000001' })).status).toBe(202);
    expect((await start(booth, { photo: await makePhoto({ color: '#202020' }), requestId: 'request-0000000002' })).status).toBe(429);
  });

  it('limits portraits made at the same moment', async () => {
    const booth = await makeBooth({ maxConcurrentGenerations: 1 });
    booth.fake.statuses = ['processing'];
    expect((await start(booth, { photo: await makePhoto({ color: '#101010' }), requestId: 'request-0000000001' })).status).toBe(202);
    expect((await start(booth, { photo: await makePhoto({ color: '#202020' }), requestId: 'request-0000000002' })).status).toBe(429);
  });

  it('allows one paid portrait per visit', async () => {
    const booth = await makeBooth();
    const visit = 'visit-one-portrait-1';
    const first = await (await start(booth, { photo: await makePhoto({ color: '#101010' }), session: visit })).json();
    const second = await (await start(booth, { photo: await makePhoto({ color: '#202020' }), requestId: 'request-0000000002', session: visit })).json();
    expect(second.id).toBe(first.id);
    await finish(booth, first.id);
    expect(booth.fake.submits).toHaveLength(1);
  });

  it('does not use up the visit when a submit is refused', async () => {
    const booth = await makeBooth();
    booth.fake.submitResponse = Response.json({ message: 'bad' }, { status: 400 });
    const visit = 'visit-refused-0000001';
    const first = await (await start(booth, { photo: await makePhoto({ color: '#101010' }), session: visit })).json();
    expect((await finish(booth, first.id)).status).toBe('failed');
    booth.fake.submitResponse = null;
    const retry = await start(booth, { photo: await makePhoto({ color: '#202020' }), requestId: 'request-0000000002', session: visit });
    expect(retry.status).toBe(202);
  });

  it('needs paid requests to name the visit', async () => {
    const booth = await makeBooth();
    const response = await start(booth, { session: 'short' });
    expect(response.status).toBe(422);
    expect(await detail(response)).toBe('bad_session_id');
  });
});

describe('requests', () => {
  it('refuses invalid requests before anything is paid', async () => {
    const booth = await makeBooth();
    const cases = [
      [{ template: 'nope' }, 422, 'unknown_template'],
      [{ 'X-Experience': 'trio' }, 422, 'bad_experience'],
      [{ 'X-People-Count': '9' }, 422, 'bad_people_count'],
      [{ requestId: 'short' }, 422, 'bad_request_id'],
      [{ 'Content-Type': 'image/gif' }, 415, 'unsupported_type'],
    ];
    for (const [options, status, code] of cases) {
      const response = await start(booth, options);
      expect([response.status, await detail(response)]).toEqual([status, code]);
    }
    expect((await start(booth, { photo: Buffer.from('not an image') })).status).toBe(422);
    expect(booth.fake.submits).toHaveLength(0);
  });

  it('refuses an upload that is too large', async () => {
    const booth = await makeBooth({ maxUploadBytes: 1000 });
    const response = await start(booth, { photo: Buffer.alloc(5000) });
    expect(response.status).toBe(413);
  });

  it('refuses a photo with no face before the provider or the usage log', async () => {
    const booth = await makeBooth({ requireFace: true });
    const response = await start(booth, { photo: await makePhoto({ width: 800, height: 1000 }) });
    expect(response.status).toBe(422);
    expect(await detail(response)).toBe('no_face');
    expect(booth.fake.submits).toHaveLength(0);
    const log = new Ledger(booth.settings.databasePath);
    expect(await log.rows()).toHaveLength(0);
    log.close();
  });

  it('only lets the face check be switched off in settings', async () => {
    const { loadSettings } = await import('../config.js');
    expect(loadSettings({}, { envFile: null }).requireFace).toBe(true);
  });
});

describe('pairing', () => {
  it('keeps an unpaired device from generating or reading', async () => {
    const booth = await makeBooth({ paired: false });
    expect((await start(booth)).status).toBe(401);
    expect((await booth.get('/api/generations/any')).status).toBe(401);
    expect((await (await booth.get('/api/health')).json()).paired).toBe(false);
    expect(booth.fake.submits).toHaveLength(0);
  });

  it('pairs with the code and sets a safe cookie', async () => {
    const booth = await makeBooth({ paired: false });
    const wrong = await booth.post('/api/pair', { headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'code=nope' });
    expect(wrong.status).toBe(401);
    const right = await booth.post('/api/pair', {
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: `code=${PAIRING_CODE}`,
    });
    expect(right.status).toBe(200);
    const cookie = right.headers.get('set-cookie');
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/api/);
    expect(cookie).not.toContain(PAIRING_CODE);
    const paired = await booth.get('/api/health', { headers: { cookie: cookie.split(';')[0] } });
    expect((await paired.json()).paired).toBe(true);
  });

  it('limits pairing attempts', async () => {
    const booth = await makeBooth({ paired: false });
    const statuses = [];
    for (let i = 0; i < 7; i++) {
      statuses.push(
        (await booth.post('/api/pair', { headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'code=x' })).status,
      );
    }
    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses[5]).toBe(429);
  });

  it('allows no paid generation without a long pairing code', async () => {
    const booth = await makeBooth({ kioskToken: 'short' });
    expect((await (await booth.get('/api/health')).json()).paid_generation).toBe(false);
    expect((await start(booth)).status).toBe(401);
    const pair = await booth.post('/api/pair', { headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'code=short' });
    expect(pair.status).toBe(503);
    expect(booth.fake.submits).toHaveLength(0);
  });

  it('needs pairing in mock mode too once a code is set', async () => {
    const booth = await makeBooth({ paid: false, kioskToken: PAIRING_CODE, paired: false });
    expect((await start(booth)).status).toBe(401);
  });

  it('is unpaired by changing the code', async () => {
    const booth = await makeBooth();
    const other = await makeBooth({ kioskToken: `${PAIRING_CODE}-changed`, paired: false });
    const response = await other.get('/api/health', { headers: { cookie: booth.cookie } });
    expect((await response.json()).paired).toBe(false);
  });
});

describe('prompts', () => {
  const lines = (text) => text.replaceAll('\r\n', '\n').trim();

  it('has all 60 prompts and sends each its own text', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const booth = await makeBooth({ dailyGenerationLimit: 1000, perMinuteLimit: 1000 });
    const folders = { single: '01-single-person', duo: '02-duo', family: '03-family' };
    let n = 0;
    for (const [template, animal] of Object.entries(ANIMAL_FOLDERS)) {
      for (const [experience, folder] of Object.entries(folders)) {
        const people = experience === 'family' ? { 'X-People-Count': '4' } : {};
        const created = await start(booth, {
          template,
          'X-Experience': experience,
          requestId: `request-${String(++n).padStart(10, '0')}`,
          photo: await makePhoto({ color: `#${(n * 4000).toString(16).padStart(6, '0').slice(-6)}` }),
          ...people,
        });
        expect(created.status).toBe(202);
        await finish(booth, (await created.json()).id);
        const sent = booth.fake.submits.at(-1).body.prompt;
        const file = lines(readFileSync(join(booth.settings.promptVariationsPath, animal, folder, 'prompt.txt'), 'utf8'));
        expect(lines(sent).endsWith(file)).toBe(true);
        if (experience === 'family') expect(sent).toContain('4 people are');
      }
    }
    expect(booth.fake.submits).toHaveLength(60);
    expect(new Set(booth.fake.submits.map((s) => s.body.prompt)).size).toBe(60);
  });

  it('fixes the people in single and duo and refuses impossible mixes', async () => {
    const booth = await makeBooth({ paid: false });
    const refused = [
      ['single', '3'],
      ['duo', '1'],
      ['family', ''],
      ['family', '1'],
    ];
    for (const [experience, count] of refused) {
      const response = await start(booth, { 'X-Experience': experience, ...(count ? { 'X-People-Count': count } : {}) });
      expect(response.status, `${experience}/${count}`).toBe(422);
    }
    expect((await start(booth, { 'X-Experience': 'single', 'X-People-Count': '1', requestId: 'request-0000000002' })).status).toBe(202);
    expect((await start(booth, { 'X-Experience': 'duo', requestId: 'request-0000000003' })).status).toBe(202);
    expect((await start(booth, { 'X-Experience': 'family', 'X-People-Count': '8', requestId: 'request-0000000004' })).status).toBe(202);
  });

  it('ignores a prompt sent in the request', async () => {
    const booth = await makeBooth();
    const created = await start(booth, { 'X-Prompt': 'draw a cat', prompt: 'draw a cat' });
    await finish(booth, (await created.json()).id);
    expect(booth.fake.submits[0].body.prompt).not.toContain('draw a cat');
  });

  it('does not treat one photo as a repeat across experiences', async () => {
    const booth = await makeBooth();
    const photo = await makePhoto();
    const single = await (await start(booth, { photo, session: 'visit-a-0000000001' })).json();
    const duo = await (await start(booth, { photo, 'X-Experience': 'duo', requestId: 'request-0000000002', session: 'visit-b-0000000002' })).json();
    expect(duo.id).not.toBe(single.id);
  });

  it('will not start without all its prompts, and names what is wrong', async () => {
    const { mkdtempSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { createApp } = await import('../app.js');
    const { loadSettings } = await import('../config.js');
    const empty = mkdtempSync(join(tmpdir(), 'no-prompts-'));
    const settings = loadSettings({ aiProvider: 'mock', promptVariationsPath: empty, databasePath: join(empty, 'u.db'), sharePath: join(empty, 's') }, { envFile: null });
    expect(() => createApp(settings)).toThrow(/60 of 60 prompt files cannot be used[\s\S]*01-asiatic-lion\/01-single-person: prompt.txt is missing/);
  });
});

describe('downloads', () => {
  const download = { publicBaseUrl: 'https://photos.example.test', allowedHosts: '127.0.0.1' };

  it('serves the portrait through a QR link, and each visitor has their own', async () => {
    const booth = await makeBooth(download);
    const ids = [];
    const links = [];
    for (const color of ['#101010', '#202020']) {
      const created = await (await start(booth, { photo: await makePhoto({ color }), requestId: `request-${ids.length}000000000`.slice(0, 18) })).json();
      await finish(booth, created.id);
      const link = await (await booth.post(`/api/generations/${created.id}/link?lang=gu`)).json();
      links.push(link);
      ids.push(created.id);
    }
    expect(links[0].url).toMatch(/^https:\/\/photos\.example\.test\/d\/[A-Za-z0-9_-]{32,}\?lang=gu$/);
    expect(links[0].qr.startsWith('data:image/svg+xml;base64,')).toBe(true);
    expect(links[0].url).not.toBe(links[1].url);
    expect(links[0].expires_in).toBeGreaterThan(3500);

    const token = new URL(links[0].url).pathname;
    const page = await fetch(`${booth.base}${token}?lang=en`);
    expect(page.status).toBe(200);
    expect(page.headers.get('cache-control')).toBe('no-store');
    const photo = await fetch(`${booth.base}${token}/photo.png?download=1`);
    expect(photo.status).toBe(200);
    expect(photo.headers.get('content-type')).toBe('image/png');
    expect(photo.headers.get('content-disposition')).toContain('attachment');
    const meta = await sharp(Buffer.from(await photo.arrayBuffer())).metadata();
    expect([meta.width, meta.height]).toEqual([836, 1254]);
  });

  it('expires a link and deletes the portrait', async () => {
    const { readdirSync } = await import('node:fs');
    const booth = await makeBooth({ ...download, downloadTtlMinutes: 0.01 });
    const created = await (await start(booth)).json();
    await finish(booth, created.id);
    const link = await (await booth.post(`/api/generations/${created.id}/link`)).json();
    const path = new URL(link.url).pathname;
    expect((await fetch(`${booth.base}${path}/photo.png`)).status).toBe(200);
    await new Promise((resolve) => setTimeout(resolve, 800));
    expect((await fetch(`${booth.base}${path}/photo.png`)).status).toBe(410);
    expect((await fetch(`${booth.base}${path}`)).status).toBe(410);
    expect(readdirSync(booth.settings.sharePath).filter((f) => f.endsWith('.png'))).toHaveLength(0);
  });

  it('gives no link without a public address', async () => {
    const booth = await makeBooth();
    const created = await (await start(booth)).json();
    await finish(booth, created.id);
    expect((await booth.post(`/api/generations/${created.id}/link`)).status).toBe(503);
    expect((await (await booth.get('/api/health')).json()).downloads).toBe(false);
  });

  it('needs pairing to ask for a link', async () => {
    const booth = await makeBooth({ ...download, paired: false });
    expect((await booth.post('/api/generations/any/link')).status).toBe(401);
  });

  it('has a download server with nothing but downloads', async () => {
    const { createShareApp } = await import('../shareServer.js');
    const { mkdtempSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { loadSettings } = await import('../config.js');
    const settings = loadSettings({ sharePath: join(mkdtempSync(join(tmpdir(), 'share-')), 's') }, { envFile: null });
    const server = createShareApp(settings).listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    expect((await fetch(`${base}/api/health`)).status).toBe(404);
    expect((await fetch(`${base}/api/generations`, { method: 'POST' })).status).toBe(404);
    expect((await fetch(`${base}/d/${'a'.repeat(43)}`)).status).toBe(410);
    server.close();
  });
});

describe('logs', () => {
  it('hides job IDs in the access log and holds no secrets', async () => {
    const { hideSecretPaths } = await import('../logs.js');
    expect(hideSecretPaths('GET /api/generations/abc123DEF/image 200')).toBe('GET /api/generations/:id/image 200');
    expect(hideSecretPaths('GET /d/abcdefgh?lang=en')).toBe('GET /d/:id?lang=en');

    const lines = [];
    const original = console.log;
    process.env.BOOTH_QUIET = '0';
    console.log = (line) => lines.push(String(line));
    try {
      const booth = await makeBooth();
      const created = await (await start(booth)).json();
      await finish(booth, created.id);
      await booth.get(`/api/generations/${created.id}/image`);
      await new Promise((resolve) => setTimeout(resolve, 50));
    } finally {
      console.log = original;
      process.env.BOOTH_QUIET = '1';
    }
    const log = lines.join('\n');
    expect(log).not.toContain(FAKE_KEY);
    expect(log).not.toContain(PAIRING_CODE);
    expect(log).not.toContain('SECRET');
    expect(log).not.toContain('files.example.test');
  });
});

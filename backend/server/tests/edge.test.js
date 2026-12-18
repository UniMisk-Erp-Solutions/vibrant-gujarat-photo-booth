// The Supabase Edge Function `booth`, tested with a fake WaveSpeed and a fake Supabase.
// No test reaches the network or spends money.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { checkPayload, NotSent } from '../../../supabase/functions/booth/wavespeed.js';
import * as images from '../../../supabase/functions/booth/images.js';
import { FakeEdgeSupabase, makeEdge, settle, startEdge, BOOTH, SERVICE_KEY } from './edgeHelpers.js';
import { FAKE_KEY, makePhoto, PAIRING_CODE } from './helpers.js';

const json = (response) => response.json();
const code = async (response) => (await response.json()).detail?.code;
const tokenOf = (link) => link.url.match(/\/d\/([^?]+)/)[1];

// A JPEG with an EXIF block (location-like text and an orientation) in front of the picture data
async function jpegWithExif(orientation) {
  const base = await makePhoto({ width: 600, height: 800, format: 'jpeg' });
  const tiff = Buffer.concat([
    Buffer.from('MM\0*\0\0\0\x08', 'binary'),
    Buffer.from([0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0]),
    Buffer.from('GPS-SECRET-LOCATION'),
  ]);
  const body = Buffer.concat([Buffer.from('Exif\0\0'), tiff]);
  const length = Buffer.from([(body.length + 2) >> 8, (body.length + 2) & 255]);
  return Buffer.concat([base.subarray(0, 2), Buffer.from([0xff, 0xe1]), length, body, base.subarray(2)]);
}

describe('health and pairing', () => {
  it('reports what the booth can do, and whether this device is paired', async () => {
    const edge = await makeEdge({ paired: true });
    expect(await json(await edge.get('/api/health'))).toMatchObject({ status: 'ok', provider: 'wavespeed', paid_generation: true, paired: true, archive: true });
    const unpaired = await makeEdge({ paired: false, fake: edge.fake, supabase: edge.supabase });
    expect(await json(await unpaired.get('/api/health'))).toMatchObject({ paired: false });
  });

  it('keeps paid generation off by default', async () => {
    const edge = await makeEdge({ paid: false });
    expect(await json(await edge.get('/api/health'))).toMatchObject({ paid_generation: false });
    expect((await startEdge(edge)).status).toBe(503);
    expect(edge.fake.submits).toHaveLength(0);
    expect(edge.supabase.reserveCalls).toBe(0);
  });

  it('says paid generation is off when the archive does not work', async () => {
    const supabase = new FakeEdgeSupabase();
    supabase.bucketPublic = true;
    const edge = await makeEdge({ supabase });
    expect(await json(await edge.get('/api/health'))).toMatchObject({ paid_generation: false, archive: false });
  });

  it('pairs with the right code and sets a secure cookie that holds no code', async () => {
    const edge = await makeEdge({ paired: false });
    const wrong = await edge.post('/api/pair', { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: 'nope' }) });
    expect(wrong.status).toBe(401);
    expect(wrong.headers.get('set-cookie')).toBeNull();

    const right = await edge.post('/api/pair', { headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `code=${PAIRING_CODE}` });
    expect(right.status).toBe(200);
    expect(await right.json()).toEqual({ paired: true });
    const cookie = right.headers.get('set-cookie');
    expect(cookie).toMatch(/^kiosk=[0-9a-f]{64};/);
    for (const part of ['Secure', 'HttpOnly', 'SameSite=Strict', 'Path=/api', `Max-Age=${90 * 86400}`]) expect(cookie).toContain(part);
    expect(cookie).not.toContain(PAIRING_CODE);

    // and the cookie then pairs a device
    const device = await makeEdge({ paired: false, fake: edge.fake, supabase: edge.supabase });
    const response = await device.get('/api/health', { headers: { cookie: cookie.split(';')[0] } });
    expect(await json(response)).toMatchObject({ paired: true });
  });

  it('accepts the code as JSON too, and refuses after five attempts a minute', async () => {
    const edge = await makeEdge({ paired: false });
    const attempt = () => edge.post('/api/pair', { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: 'wrong' }) });
    for (let i = 0; i < 5; i++) expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(429);
  });

  it('has no pairing without a long code, and sends the pairing page address', async () => {
    const edge = await makeEdge({ paired: false, KIOSK_TOKEN: 'short' });
    expect((await edge.post('/api/pair', { body: 'code=short' })).status).toBe(503);
    expect(await json(await edge.get('/api/health'))).toMatchObject({ paired: false, paid_generation: false });
    const page = await edge.get('/api/pair');
    expect(page.status).toBe(302);
    expect(page.headers.get('location')).toBe('/pair.html');
  });

  it('answers 404 for anything else', async () => {
    const edge = await makeEdge();
    expect((await edge.get('/api/nothing')).status).toBe(404);
  });
});

describe('generation', () => {
  it('needs a paired device', async () => {
    const edge = await makeEdge({ paired: false });
    const response = await startEdge(edge);
    expect(response.status).toBe(401);
    expect(edge.fake.submits).toHaveLength(0);
    expect((await edge.get(`/api/generations/${'a'.repeat(20)}`)).status).toBe(401);
  });

  it.each([
    ['unknown_template', { template: 'unicorn' }],
    ['bad_experience', { 'X-Experience': 'trio' }],
    ['bad_people_count', { 'X-Experience': 'duo', 'X-People-Count': '3' }],
    ['bad_people_count', { 'X-Experience': 'family' }],
    ['bad_request_id', { requestId: 'short' }],
    ['bad_session_id', { 'X-Session-Id': 'x' }],
  ])('refuses %s before spending anything', async (expected, headers) => {
    const edge = await makeEdge();
    const response = await startEdge(edge, headers);
    expect(response.status).toBe(422);
    expect(await code(response)).toBe(expected);
    expect(edge.fake.submits).toHaveLength(0);
    expect(edge.supabase.reserveCalls).toBe(0);
  });

  it('refuses a file that is not a PNG or JPEG, is too small, or is rotated', async () => {
    const edge = await makeEdge();
    for (const body of [Buffer.from('not an image'), await makePhoto({ width: 100, height: 100 }), await jpegWithExif(6)]) {
      const response = await startEdge(edge, { photo: body });
      expect(response.status).toBe(422);
      expect(await code(response)).toBe('invalid_image');
    }
    expect((await startEdge(edge, { 'Content-Type': 'image/gif' })).status).toBe(415);
    expect(edge.fake.submits).toHaveLength(0);
  });

  it('refuses an upload over the limit', async () => {
    const edge = await makeEdge({ MAX_UPLOAD_BYTES: '1000' });
    expect((await startEdge(edge)).status).toBe(413);
    expect(edge.fake.submits).toHaveLength(0);
  });

  it('makes one portrait: sends exactly the fixed request, archives the result, and serves it', async () => {
    const edge = await makeEdge();
    const photo = await makePhoto({ width: 720, height: 1080 });
    const started = await startEdge(edge, { photo, session: 'visit-0000000000001' });
    expect(started.status).toBe(202);
    const job = await started.json();
    expect(job).toMatchObject({ status: 'processing', placeholder: false, template: 'asiaticLion' });

    // what was sent to WaveSpeed
    expect(edge.fake.submits).toHaveLength(1);
    const sent = edge.fake.submits[0].body;
    expect(Object.keys(sent).toSorted()).toEqual(['aspect_ratio', 'images', 'output_format', 'prompt', 'resolution']);
    expect(sent).toMatchObject({ resolution: '1k', aspect_ratio: '2:3', output_format: 'png' });
    expect(sent.images).toHaveLength(1);
    expect(sent.images[0]).toMatch(/^data:image\/png;base64,/);
    expect(sent.prompt).toContain('Gir National Park');
    expect(edge.fake.submits[0].headers.Authorization).toBe(`Bearer ${FAKE_KEY}`);

    const done = await settle(edge, job.id);
    expect(done).toMatchObject({ status: 'succeeded', error: null });
    expect(edge.fake.downloads).toHaveLength(1);

    // archived for good, with nothing of the visitor's photograph
    const { portraits, attempts, jobs } = edge.supabase.tables;
    expect(portraits).toHaveLength(1);
    expect(portraits[0]).toMatchObject({ provider: 'wavespeed', template_id: 'asiaticLion', experience: 'single', people: 1, content_type: 'image/png', session_id: 'visit-0000000000001' });
    expect(edge.supabase.objects.size).toBe(1);
    const stored = [...edge.supabase.objects.values()][0];
    expect(Buffer.from(stored).equals(Buffer.from(edge.fake.output))).toBe(true);
    expect(Buffer.from(stored).equals(Buffer.from(photo))).toBe(false);
    expect(attempts[0]).toMatchObject({ status: 'succeeded', task_id: 'task-1' });
    expect(jobs[0]).toMatchObject({ status: 'succeeded', portrait_id: portraits[0].id });
    expect(JSON.stringify([portraits, attempts, jobs])).not.toContain(photo.toString('base64').slice(0, 60));

    const image = await edge.get(`/api/generations/${job.id}/image`);
    expect(image.status).toBe(200);
    expect(image.headers.get('content-type')).toBe('image/png');
    expect(image.headers.get('cache-control')).toBe('no-store');
    expect(Buffer.from(await image.arrayBuffer()).equals(Buffer.from(edge.fake.output))).toBe(true);
  });

  it('sends a family its stated number of people', async () => {
    const edge = await makeEdge();
    await startEdge(edge, { 'X-Experience': 'family', 'X-People-Count': '4' });
    expect(edge.fake.submits[0].body.prompt).toContain('STATED NUMBER OF PEOPLE: the visitor says 4 people are');
  });

  it('removes the location and other metadata from a JPEG before it leaves', async () => {
    const edge = await makeEdge();
    await startEdge(edge, { photo: await jpegWithExif(1), 'Content-Type': 'image/jpeg' });
    const sent = Buffer.from(edge.fake.submits[0].body.images[0].split(',')[1], 'base64');
    expect(sent.includes(Buffer.from('GPS-SECRET-LOCATION'))).toBe(false);
    expect(sent.subarray(0, 2).toString('hex')).toBe('ffd8');
    expect(edge.fake.submits[0].body.images[0]).toMatch(/^data:image\/jpeg;base64,/);
  });

  it('has no image until the picture is done', async () => {
    const edge = await makeEdge();
    const job = await (await startEdge(edge)).json();
    expect((await edge.get(`/api/generations/${job.id}/image`)).status).toBe(409);
  });

  it('asking again with the same request costs nothing, and a visit gets one portrait', async () => {
    const edge = await makeEdge();
    const first = await (await startEdge(edge, { session: 'visit-0000000000001' })).json();
    const again = await (await startEdge(edge, { session: 'visit-0000000000001' })).json();
    expect(again.id).toBe(first.id);
    // another photo and animal in the same visit gets the portrait already being made
    const other = await (
      await startEdge(edge, { session: 'visit-0000000000001', requestId: 'request-0000000002', template: 'blackbuck', photo: await makePhoto({ color: '#aa0000', width: 720, height: 1080 }) })
    ).json();
    expect(other.id).toBe(first.id);
    expect(edge.fake.submits).toHaveLength(1);
    expect(edge.supabase.reserveCalls).toBe(1);
  });

  it('refuses a reused request ID for a different photo', async () => {
    const edge = await makeEdge();
    await startEdge(edge);
    const response = await startEdge(edge, { photo: await makePhoto({ color: '#00aa00', width: 720, height: 1080 }), session: 'visit-0000000000002' });
    expect(response.status).toBe(409);
    expect(await code(response)).toBe('request_conflict');
  });

  it.each([
    ['visit', 'used'],
    ['photo', 'limit'],
    ['daily', 'limit'],
    ['minute', 'limit'],
    ['concurrent', 'limit'],
  ])('answers 429 when the %s limit is reached (%s), and sends nothing', async (limit, expected) => {
    const supabase = new FakeEdgeSupabase();
    supabase.reserveLimit = limit;
    const edge = await makeEdge({ supabase });
    const response = await startEdge(edge);
    expect(response.status).toBe(429);
    expect(await code(response)).toBe(expected);
    expect(edge.fake.submits).toHaveLength(0);
  });

  it('refuses before reserving or sending anything when the archive is not working', async () => {
    for (const set of [(s) => (s.bucketPublic = true), (s) => (s.bucketMissing = true)]) {
      const supabase = new FakeEdgeSupabase();
      set(supabase);
      const edge = await makeEdge({ supabase });
      const response = await startEdge(edge);
      expect(response.status).toBe(503);
      expect(edge.supabase.reserveCalls).toBe(0);
      expect(edge.fake.submits).toHaveLength(0);
    }
  });

  it('answers 503 when the job table is down, before anything is sent', async () => {
    const supabase = new FakeEdgeSupabase();
    supabase.failJobs = true;
    const edge = await makeEdge({ supabase });
    expect((await startEdge(edge)).status).toBe(503);
    expect(edge.fake.submits).toHaveLength(0);
  });

  it('does not report success when the archive fails, and collects the same paid task again for free', async () => {
    for (const flag of ['failStorage', 'failInsert']) {
      const supabase = new FakeEdgeSupabase();
      const edge = await makeEdge({ supabase });
      const job = await (await startEdge(edge)).json();
      supabase[flag] = true;
      const failed = await settle(edge, job.id);
      expect(failed).toMatchObject({ status: 'failed', error: 'failed' });
      expect((await edge.get(`/api/generations/${job.id}/image`)).status).toBe(409);
      expect(supabase.tables.portraits).toHaveLength(0);
      expect(supabase.objects.size).toBe(0); // an image whose row failed is not left behind
      expect(supabase.tables.attempts[0].status).toBe('submitted');

      supabase[flag] = false;
      const retry = await (await startEdge(edge)).json();
      expect(retry.id).not.toBe(job.id);
      expect((await settle(edge, retry.id)).status).toBe('succeeded');
      expect(edge.fake.submits).toHaveLength(1); // the same task, not a second purchase
      expect(supabase.tables.portraits).toHaveLength(1);
    }
  });

  it('records a refused request as not charged, and an unclear one as uncertain', async () => {
    const refused = await makeEdge();
    refused.fake.submitResponse = Response.json({}, { status: 400 });
    expect(await (await startEdge(refused)).json()).toMatchObject({ status: 'failed', error: 'failed' });
    expect(refused.supabase.tables.attempts[0]).toMatchObject({ status: 'failed', billable: 0 });

    const unclear = await makeEdge();
    unclear.fake.submitResponse = new Error('network');
    expect(await (await startEdge(unclear)).json()).toMatchObject({ status: 'failed' });
    expect(unclear.supabase.tables.attempts[0].status).toBe('uncertain');
  });

  it('stops waiting after the time limit, keeping the task so a retry collects it', async () => {
    const edge = await makeEdge({ JOB_TIMEOUT_SECONDS: '0.05' });
    edge.fake.statuses = ['processing'];
    const job = await (await startEdge(edge)).json();
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(await settle(edge, job.id)).toMatchObject({ status: 'failed', error: 'timeout' });
    expect(edge.supabase.tables.attempts[0].status).toBe('submitted');
  });

  it('saves the portrait once even when checks happen at the same moment', async () => {
    const edge = await makeEdge();
    const job = await (await startEdge(edge)).json();
    edge.fake.statuses = ['completed'];
    const results = await Promise.all([edge.get(`/api/generations/${job.id}`), edge.get(`/api/generations/${job.id}`), edge.get(`/api/generations/${job.id}`)]);
    expect(results.every((r) => r.status === 200)).toBe(true);
    expect((await settle(edge, job.id)).status).toBe('succeeded');
    expect(edge.supabase.tables.portraits).toHaveLength(1);
    expect(edge.supabase.objects.size).toBe(1);
  });

  it('rejects a result that is not a 1k 2:3 PNG, without archiving it', async () => {
    const edge = await makeEdge();
    edge.fake.output = await makePhoto({ width: 1000, height: 1000 });
    const job = await (await startEdge(edge)).json();
    expect(await settle(edge, job.id)).toMatchObject({ status: 'failed' });
    expect(edge.supabase.tables.portraits).toHaveLength(0);
    expect(edge.supabase.tables.attempts[0].status).toBe('uncertain');
  });

  it('forgets a finished job when the visit ends, but keeps the archived portrait', async () => {
    const edge = await makeEdge();
    const job = await (await startEdge(edge)).json();
    await settle(edge, job.id);
    expect((await edge.delete(`/api/generations/${job.id}`)).status).toBe(204);
    expect((await edge.get(`/api/generations/${job.id}`)).status).toBe(404);
    expect(edge.supabase.tables.portraits).toHaveLength(1);
    expect(edge.supabase.objects.size).toBe(1);
  });

  it('never leaks a key in an answer', async () => {
    const edge = await makeEdge();
    edge.fake.submitResponse = Response.json({ detail: `${FAKE_KEY} secret` }, { status: 400 });
    const answers = [await (await startEdge(edge)).text(), await (await edge.get('/api/health')).text()];
    for (const text of answers) for (const secret of [FAKE_KEY, SERVICE_KEY, PAIRING_CODE]) expect(text).not.toContain(secret);
  });
});

describe('QR download links', () => {
  async function portrait(edge) {
    const job = await (await startEdge(edge)).json();
    await settle(edge, job.id);
    return job;
  }

  it('makes a 60 minute link with a QR code, the same one when asked again', async () => {
    const edge = await makeEdge();
    const job = await portrait(edge);
    const link = await json(await edge.post(`/api/generations/${job.id}/link?lang=gu`));
    expect(link.url).toMatch(new RegExp(`^${BOOTH}/d/[A-Za-z0-9_-]{43}\\?lang=gu$`));
    expect(link.qr).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(link.expires_in).toBeGreaterThan(3590);
    expect(link.expires_in).toBeLessThanOrEqual(3600);

    const again = await json(await edge.post(`/api/generations/${job.id}/link?lang=gu`));
    expect(again.url).toBe(link.url);

    // only a hash is stored, never the token
    const token = tokenOf(link);
    expect(edge.supabase.tables.portraits[0].download_token_hash).toBe(createHash('sha256').update(token).digest('hex'));
    expect(JSON.stringify(edge.supabase.tables)).not.toContain(token);
  });

  it('serves the page data and the portrait while the link works', async () => {
    const edge = await makeEdge();
    const job = await portrait(edge);
    const token = tokenOf(await json(await edge.post(`/api/generations/${job.id}/link`)));
    // no pairing is needed: the token is the permission
    const visitor = await makeEdge({ paired: false, fake: edge.fake, supabase: edge.supabase });
    const info = await visitor.get(`/api/download/${token}`);
    expect(info.status).toBe(200);
    expect((await info.json()).expires_in).toBeGreaterThan(3590);
    const picture = await visitor.get(`/d/${token}/photo.png`);
    expect(picture.status).toBe(200);
    expect(picture.headers.get('content-type')).toBe('image/png');
    expect(picture.headers.get('content-disposition')).toContain('inline');
    expect(picture.headers.get('x-robots-tag')).toContain('noindex');
    expect(Buffer.from(await picture.arrayBuffer()).equals(Buffer.from(edge.fake.output))).toBe(true);
    expect((await visitor.get(`/d/${token}/photo.png?download=1`)).headers.get('content-disposition')).toContain('attachment');
  });

  it('stops working after 60 minutes, and keeps the archived portrait', async () => {
    const edge = await makeEdge();
    const job = await portrait(edge);
    const token = tokenOf(await json(await edge.post(`/api/generations/${job.id}/link`)));
    edge.supabase.tables.portraits[0].download_expires_at = new Date(Date.now() - 1000).toISOString();
    expect((await edge.get(`/api/download/${token}`)).status).toBe(410);
    expect((await edge.get(`/d/${token}/photo.png`)).status).toBe(410);
    expect(edge.supabase.tables.portraits).toHaveLength(1);
    expect(edge.supabase.objects.size).toBe(1);
  });

  it('refuses a made-up or malformed token', async () => {
    const edge = await makeEdge();
    await portrait(edge);
    expect((await edge.get(`/api/download/${'A'.repeat(43)}`)).status).toBe(410);
    expect((await edge.get('/api/download/short')).status).toBe(410);
    expect((await edge.get('/d/short/photo.png')).status).toBe(410);
  });

  it('works again after the function restarts: nothing depends on memory', async () => {
    const edge = await makeEdge();
    const job = await portrait(edge);
    const link = await json(await edge.post(`/api/generations/${job.id}/link`));
    const restarted = await makeEdge({ fake: edge.fake, supabase: edge.supabase });
    expect((await json(await restarted.post(`/api/generations/${job.id}/link`))).url).toBe(link.url);
    expect((await restarted.get(`/api/download/${tokenOf(link)}`)).status).toBe(200);
  });

  it('says 503, not "expired", when the archive cannot be asked', async () => {
    const edge = await makeEdge();
    const job = await portrait(edge);
    const token = tokenOf(await json(await edge.post(`/api/generations/${job.id}/link`)));
    edge.supabase.fetch = async () => {
      throw new TypeError('fetch failed');
    };
    const down = await makeEdge({ fake: edge.fake, supabase: edge.supabase });
    expect((await down.get(`/api/download/${token}`)).status).toBe(503);
    expect((await down.get(`/d/${token}/photo.png`)).status).toBe(503);
  });

  it('is not available without a public address', async () => {
    const edge = await makeEdge({ PUBLIC_BASE_URL: '' });
    const job = await portrait(edge);
    expect((await edge.post(`/api/generations/${job.id}/link`)).status).toBe(503);
  });
});

describe('image checks and payload gate', () => {
  it('reads the size from the header and drops PNG text chunks without touching the picture', async () => {
    const png = await makePhoto({ width: 720, height: 1080 });
    const text = Buffer.concat([Buffer.from([0, 0, 0, 12]), Buffer.from('tEXtComment\0hi!!'), Buffer.from([0, 0, 0, 0])]);
    const withText = Buffer.concat([png.subarray(0, 33), text, png.subarray(33)]);
    const { bytes, mediaType } = images.preparePhoto(withText);
    expect(mediaType).toBe('image/png');
    expect(Buffer.from(bytes).includes(Buffer.from('tEXt'))).toBe(false);
    expect(bytes.length).toBeLessThan(withText.length);
    // only metadata went: the picture data is untouched and the result is stable
    expect(Buffer.from(bytes).includes(Buffer.from('IDAT'))).toBe(true);
    expect(Buffer.from(images.preparePhoto(bytes).bytes).equals(Buffer.from(bytes))).toBe(true);
    expect(bytes.length).toBeLessThanOrEqual(png.length);
  });

  it('refuses a payload with anything but the fixed output', () => {
    const ok = { prompt: 'p', images: ['x'], resolution: '1k', aspect_ratio: '2:3', output_format: 'png' };
    expect(() => checkPayload(ok)).not.toThrow();
    for (const bad of [{ ...ok, resolution: '2k' }, { ...ok, aspect_ratio: '1:1' }, { ...ok, output_format: 'jpeg' }, { ...ok, images: ['a', 'b'] }, { ...ok, seed: 1 }]) {
      expect(() => checkPayload(bad)).toThrow(NotSent);
    }
  });
});

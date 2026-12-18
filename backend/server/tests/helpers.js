// Shared helpers. No test may reach the network or read backend/.env.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { afterEach } from 'vitest';
import sharp from 'sharp';

import { PortraitArchive, BUCKET } from '../archive.js';
import { createApp } from '../app.js';
import { cookieValue } from '../auth.js';
import { loadSettings } from '../config.js';
import { API, MODEL, WaveSpeedClient } from '../wavespeed.js';

process.env.BOOTH_QUIET = process.env.BOOTH_QUIET ?? '1';

export const FAKE_KEY = 'test-key-SECRET-0123456789';
export const PAIRING_CODE = 'test-pairing-code-SECRET-0123456789-abcdef';
export const OUTPUT_URL = 'https://files.example.test/private/result-SECRET.png';

export async function makePhoto({ color = '#336699', width = 600, height = 800, format = 'png', ...options } = {}) {
  return sharp({ create: { width, height, channels: 3, background: color } })[format](options).toBuffer();
}

// Answers like the documented API and records every call
export class FakeWaveSpeed {
  submits = [];
  polls = 0;
  downloads = [];
  statuses = ['processing', 'completed'];
  submitResponse = null; // a Response, or an Error to throw
  output = null;

  async init() {
    this.output = await makePhoto({ color: '#ff0000', width: 836, height: 1254 });
    return this;
  }

  fetch = async (url, init = {}) => {
    const address = String(url);
    if (init.method === 'POST') {
      this.submits.push({ headers: init.headers, body: JSON.parse(init.body), url: address });
      if (this.submitResponse instanceof Error) throw this.submitResponse;
      if (typeof this.submitResponse === 'function') return this.submitResponse(init);
      return this.submitResponse ?? Response.json({ data: { id: `task-${this.submits.length}` } });
    }
    if (new URL(address).host === 'files.example.test') {
      this.downloads.push(address);
      return new Response(this.output, { status: 200 });
    }
    const status = this.statuses[Math.min(this.polls, this.statuses.length - 1)];
    this.polls += 1;
    const outputs = status === 'completed' ? [OUTPUT_URL, `${OUTPUT_URL}2`] : [];
    return Response.json({ data: { status, outputs } });
  };
}

export const SUPABASE_URL = 'https://project.example.test';
export const KEY = 'supabase-service-key-SECRET-0123456789';

// Supabase as it answers the portrait archive: Storage objects and the `portraits` table.
// Nothing here touches the network.
export class FakeSupabase {
  objects = new Map(); // path -> Buffer
  rows = [];
  requests = [];
  failStorage = false; // uploads answer 500
  failDatabase = false; // the whole table answers 500
  failInsert = false; // only adding a row answers 500
  failReads = false; // reading an object answers 500
  failBucket = false; // the bucket lookup answers 500
  bucketMissing = false; // the bucket does not exist
  bucketPublic = false; // the bucket is public (a mistake)
  unreachable = false; // every call throws, as with no network

  fetch = async (url, init = {}) => {
    if (this.unreachable) throw new TypeError('fetch failed');
    const address = new URL(String(url));
    const method = init.method ?? 'GET';
    this.requests.push({ method, path: address.pathname, headers: init.headers, search: address.search });
    if (address.pathname === `/storage/v1/bucket/${BUCKET}`) {
      if (this.failBucket) return Response.json({ message: 'SECRET detail' }, { status: 500 });
      if (this.bucketMissing) return Response.json({ message: 'Bucket not found' }, { status: 404 });
      return Response.json({ id: BUCKET, name: BUCKET, public: this.bucketPublic });
    }
    const prefix = `/storage/v1/object/${BUCKET}/`;
    if (address.pathname.startsWith(prefix)) {
      const path = address.pathname.slice(prefix.length);
      if (method === 'POST') {
        if (this.failStorage) return Response.json({ message: 'SECRET detail' }, { status: 500 });
        if (this.objects.has(path)) return Response.json({}, { status: 400 });
        this.objects.set(path, Buffer.from(init.body));
        return Response.json({ Key: `${BUCKET}/${path}` });
      }
      if (method === 'DELETE') {
        this.objects.delete(path);
        return Response.json({});
      }
      if (this.failReads) return new Response('x', { status: 500 });
      return this.objects.has(path) ? new Response(this.objects.get(path)) : Response.json({}, { status: 404 });
    }
    if (address.pathname === '/rest/v1/portraits') {
      if (this.failDatabase) return Response.json({ message: 'SECRET detail' }, { status: 500 });
      const filter = (name) => address.searchParams.get(name)?.replace(/^[a-z]+\./, '');
      if (method === 'POST') {
        if (this.failInsert) return Response.json({ message: 'SECRET detail' }, { status: 500 });
        this.rows.push(JSON.parse(init.body));
        return new Response(null, { status: 201 });
      }
      if (method === 'PATCH') {
        const row = this.rows.find((r) => r.id === filter('id'));
        if (!row) return Response.json([]);
        Object.assign(row, JSON.parse(init.body));
        return Response.json([{ id: row.id }]);
      }
      if (method === 'GET') {
        const hash = filter('download_token_hash');
        if (hash === undefined) return Response.json(this.rows.slice(0, 1).map((r) => ({ id: r.id })));
        const after = address.searchParams.get('download_expires_at')?.replace(/^gt\./, '');
        const found = this.rows.filter((r) => r.download_token_hash === hash && (!after || Date.parse(r.download_expires_at) > Date.parse(after)));
        return Response.json(found);
      }
    }
    return Response.json({}, { status: 404 });
  };

  // Not trusted between calls, so a test sees each change at once
  archive = () => new PortraitArchive(SUPABASE_URL, KEY, this.fetch, { trustOkMs: 0, trustFailedMs: 0 });
  deletions = () => this.requests.filter((r) => r.method === 'DELETE');
}

const opened = [];
afterEach(async () => {
  while (opened.length) await opened.pop()();
});

/** makeBooth({paid, paired, ...settings}) returns a running booth API on a free port. */
// `archive` is the portrait archive: left out, a real-AI booth gets a working fake Supabase (the
// backend refuses paid generation without one); pass `null` for none.
export async function makeBooth({ paid = true, paired = true, fake = null, ledger = null, archive, ...overrides } = {}) {
  fake ??= await new FakeWaveSpeed().init();
  const folder = mkdtempSync(join(tmpdir(), 'booth-test-'));
  const settings = loadSettings(
    {
      aiProvider: paid ? 'wavespeed' : 'mock',
      paidGenerationEnabled: paid,
      wavespeedApiKey: paid ? FAKE_KEY : '',
      kioskToken: paid ? PAIRING_CODE : '',
      databasePath: join(folder, 'usage.db'),
      sharePath: join(folder, 'shares'),
      pollIntervalSeconds: 0.01,
      mockDelaySeconds: 0.01,
      allowedHosts: '127.0.0.1',
      dailyGenerationLimit: 20,
      perMinuteLimit: 20,
      // The test photographs are coloured shapes with no face; the face check has its own tests
      requireFace: false,
      ...overrides,
    },
    { envFile: null },
  );
  const client = settings.paidReady ? new WaveSpeedClient(settings.wavespeedApiKey, fake.fetch) : null;
  const app = createApp(settings, { client, ledger, archive: archive === undefined ? (paid ? new FakeSupabase().archive() : null) : archive });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  opened.push(async () => {
    await app.locals.close();
    await new Promise((resolve) => server.close(resolve));
    server.closeAllConnections?.();
    try {
      rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {
      // a file still in use on Windows: the system temp folder is cleaned later
    }
  });

  const code = settings.kioskToken.reveal();
  const cookie = paired && code ? `kiosk=${cookieValue(code)}` : '';
  const booth = {
    base,
    settings,
    fake,
    folder,
    app,
    cookie,
    request(path, { method = 'GET', headers = {}, body } = {}) {
      return fetch(base + path, { method, body, headers: { ...(cookie ? { cookie } : {}), ...headers } });
    },
    get: (path, options) => booth.request(path, options),
    post: (path, options) => booth.request(path, { method: 'POST', ...options }),
    delete: (path, options) => booth.request(path, { method: 'DELETE', ...options }),
  };
  return booth;
}

/** Each call is a new visit unless `session` is given. */
export async function start(booth, { photo, template = 'asiaticLion', requestId = 'request-0000000001', session, ...headers } = {}) {
  return booth.post('/api/generations', {
    body: photo ?? (await makePhoto()),
    headers: {
      'Content-Type': 'image/png',
      'X-Template-Id': template,
      'X-Request-Id': requestId,
      'X-Session-Id': session ?? randomUUID(),
      'X-Experience': 'single',
      ...headers,
    },
  });
}

export async function finish(booth, jobId, timeout = 5000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const job = await (await booth.get(`/api/generations/${jobId}`)).json();
    if (job.status !== 'processing') return job;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('job did not finish');
}

export { API, MODEL };

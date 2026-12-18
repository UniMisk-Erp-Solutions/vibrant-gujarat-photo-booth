// The permanent portrait archive, tested against a fake Supabase. No test reaches the network.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';

import { ArchiveFailed } from '../archive.js';
import { loadSettings } from '../config.js';
import { defaultHost, startApi } from '../index.js';
import { FakeSupabase, KEY, FakeWaveSpeed, finish, makeBooth, makePhoto, start } from './helpers.js';

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,64}$/;

const details = async (overrides = {}) => ({
  image: await makePhoto({ color: '#aa3322', width: 836, height: 1254 }),
  mediaType: 'image/png',
  templateId: 'asiaticLion',
  experience: 'single',
  people: 1,
  sessionId: 'visit-archive-0001',
  requestId: 'request-archive-0001',
  attemptId: 12,
  provider: 'wavespeed',
  placeholder: false,
  ...overrides,
});

afterEach(() => vi.useRealTimers());

describe('PortraitArchive', () => {
  it('stores the image in the private bucket and describes it in the table', async () => {
    const supabase = new FakeSupabase();
    const input = await details();
    const id = await supabase.archive().save(input);

    expect(supabase.objects.size).toBe(1);
    const [[path, stored]] = [...supabase.objects];
    expect(path).toMatch(/^\d{4}\/\d{2}\/[0-9a-f-]{36}\.png$/);
    expect(path).not.toContain('visit-archive');
    expect(stored.equals(input.image)).toBe(true);

    expect(supabase.rows).toHaveLength(1);
    expect(supabase.rows[0]).toEqual({
      id,
      attempt_id: 12,
      request_id: 'request-archive-0001',
      session_id: 'visit-archive-0001',
      template_id: 'asiaticLion',
      experience: 'single',
      people: 1,
      provider: 'wavespeed',
      storage_path: path,
      content_type: 'image/png',
      size_bytes: input.image.length,
    });
    // The secret key is sent to Supabase, in headers only
    expect(supabase.requests.every((r) => r.headers.Authorization === `Bearer ${KEY}`)).toBe(true);
    expect(JSON.stringify(supabase.rows)).not.toContain(KEY);
    expect(supabase.deletions()).toHaveLength(0);
  });

  it('never records a sample as a visitor portrait', async () => {
    const supabase = new FakeSupabase();
    await expect(supabase.archive().save(await details({ placeholder: true }))).rejects.toBeInstanceOf(ArchiveFailed);
    await expect(supabase.archive().save(await details({ provider: 'mock' }))).rejects.toBeInstanceOf(ArchiveFailed);
    expect(supabase.requests).toHaveLength(0);
  });

  it('fails when the image cannot be stored, and records nothing', async () => {
    const supabase = new FakeSupabase();
    supabase.failStorage = true;
    const error = await supabase.archive().save(await details()).catch((e) => e);
    expect(error).toBeInstanceOf(ArchiveFailed);
    expect(error.message).not.toContain('SECRET');
    expect(error.message).not.toContain(KEY);
    expect(supabase.rows).toHaveLength(0);
    expect(supabase.objects.size).toBe(0);
  });

  it('fails when the row cannot be saved, and does not leave an image with no row', async () => {
    const supabase = new FakeSupabase();
    supabase.failDatabase = true;
    const error = await supabase.archive().save(await details()).catch((e) => e);
    expect(error).toBeInstanceOf(ArchiveFailed);
    expect(error.message).not.toContain('SECRET');
    expect(supabase.rows).toHaveLength(0);
    expect(supabase.objects.size).toBe(0);
  });

  it('keeps a hash of the link, never the link, and serves the image through it', async () => {
    const supabase = new FakeSupabase();
    const archive = supabase.archive();
    const id = await archive.save(await details());
    const [token, expires] = await archive.createLink(id, 3600);
    expect(token).toMatch(TOKEN_PATTERN);
    expect(expires).toBeGreaterThan(Date.now() / 1000 + 3500);
    expect(supabase.rows[0].download_token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(supabase.rows)).not.toContain(token);
    expect((await archive.info(token)).placeholder).toBe(false);
    expect((await archive.image(token)).equals([...supabase.objects.values()][0])).toBe(true);
    expect(await archive.info('A'.repeat(43))).toBeNull(); // a made-up token
    expect(await archive.info('not a token')).toBeNull();
  });

  it('stops serving at the expiry time and never deletes the portrait', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const supabase = new FakeSupabase();
    const archive = supabase.archive();
    const id = await archive.save(await details());
    const [token] = await archive.createLink(id, 60 * 60);

    vi.advanceTimersByTime(59 * 60 * 1000);
    expect(await archive.info(token)).not.toBeNull();
    vi.advanceTimersByTime(2 * 60 * 1000);
    expect(await archive.info(token)).toBeNull();
    expect(await archive.image(token)).toBeNull();

    expect(supabase.deletions()).toHaveLength(0);
    expect(supabase.objects.size).toBe(1);
    expect(supabase.rows).toHaveLength(1);
    expect(supabase.rows[0].id).toBe(id);
  });

  it('survives a backend restart: links and portraits live in Supabase, not in memory', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const supabase = new FakeSupabase();
    const id = await supabase.archive().save(await details());
    const [token] = await supabase.archive().createLink(id, 60 * 60);

    const restarted = supabase.archive(); // a new process, same Supabase
    expect(await restarted.info(token)).not.toBeNull();
    expect((await restarted.image(token)).length).toBeGreaterThan(0);
    vi.advanceTimersByTime(61 * 60 * 1000);
    expect(await restarted.info(token)).toBeNull();
    expect(supabase.objects.size).toBe(1);
    // After a restart a fresh link can still be made for the same archived portrait
    const [again] = await restarted.createLink(id, 60 * 60);
    expect(await restarted.info(again)).not.toBeNull();
  });

  it('replaces an earlier link when a new one is made', async () => {
    const supabase = new FakeSupabase();
    const archive = supabase.archive();
    const id = await archive.save(await details());
    const [first] = await archive.createLink(id, 3600);
    const [second] = await archive.createLink(id, 3600);
    expect(await archive.info(first)).toBeNull();
    expect(await archive.info(second)).not.toBeNull();
  });

  it('cannot link a portrait that is not archived', async () => {
    await expect(new FakeSupabase().archive().createLink('00000000-0000-4000-8000-000000000000', 60)).rejects.toBeInstanceOf(ArchiveFailed);
  });
});

describe('the booth with the archive', () => {
  const download = { publicBaseUrl: 'https://photos.example.test', allowedHosts: '127.0.0.1' };

  it('archives a real portrait before reporting it made, whether or not it is downloaded', async () => {
    const supabase = new FakeSupabase();
    const booth = await makeBooth({ archive: supabase.archive(), ...download });
    const created = await start(booth);
    const job = await finish(booth, (await created.json()).id);
    expect(job.status).toBe('succeeded');
    expect(job.placeholder).toBe(false);

    // Saved already: nobody asked for a QR link
    expect(supabase.objects.size).toBe(1);
    expect(supabase.rows).toHaveLength(1);
    expect(supabase.rows[0]).toMatchObject({ template_id: 'asiaticLion', experience: 'single', provider: 'wavespeed' });
    expect(supabase.rows[0]).not.toHaveProperty('download_token_hash'); // no link was asked for
    const meta = await sharp([...supabase.objects.values()][0]).metadata();
    expect([meta.width, meta.height]).toEqual([836, 1254]);
    // The original visitor photograph is nowhere in the archive
    expect(supabase.rows[0]).not.toHaveProperty('photo');
    expect([...supabase.objects.values()].every((bytes) => bytes.length !== booth.settings.maxUploadBytes)).toBe(true);
  });

  it('serves a QR link from the archive, and the link expiring keeps the portrait', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const supabase = new FakeSupabase();
    const booth = await makeBooth({ archive: supabase.archive(), ...download });
    const created = await (await start(booth)).json();
    await finish(booth, created.id);

    const link = await (await booth.post(`/api/generations/${created.id}/link`)).json();
    expect(link.url).toMatch(/^https:\/\/photos\.example\.test\/d\/[A-Za-z0-9_-]{32,}\?lang=en$/);
    expect(link.expires_in).toBeGreaterThan(3500);
    const again = await (await booth.post(`/api/generations/${created.id}/link`)).json();
    expect(again.url).toBe(link.url);

    const path = new URL(link.url).pathname;
    const page = await fetch(`${booth.base}${path}`);
    expect(page.status).toBe(200);
    const photo = await fetch(`${booth.base}${path}/photo.png?download=1`);
    expect(photo.status).toBe(200);
    expect(photo.headers.get('content-disposition')).toContain('attachment');
    expect(Buffer.from(await photo.arrayBuffer()).equals([...supabase.objects.values()][0])).toBe(true);

    vi.advanceTimersByTime(61 * 60 * 1000);
    expect((await fetch(`${booth.base}${path}`)).status).toBe(410);
    expect((await fetch(`${booth.base}${path}/photo.png`)).status).toBe(410);
    expect(supabase.deletions()).toHaveLength(0);
    expect(supabase.objects.size).toBe(1);
    expect(supabase.rows).toHaveLength(1);
  });

  it('keeps a QR link working after the backend restarts', async () => {
    const supabase = new FakeSupabase();
    const first = await makeBooth({ archive: supabase.archive(), ...download });
    const created = await (await start(first)).json();
    await finish(first, created.id);
    const link = await (await first.post(`/api/generations/${created.id}/link`)).json();
    const path = new URL(link.url).pathname;

    const restarted = await makeBooth({ archive: supabase.archive(), ...download }); // no jobs, same Supabase
    expect((await fetch(`${restarted.base}${path}`)).status).toBe(200);
    const photo = await fetch(`${restarted.base}${path}/photo.png`);
    expect(photo.status).toBe(200);
    expect(Buffer.from(await photo.arrayBuffer()).equals([...supabase.objects.values()][0])).toBe(true);
  });

  it.each(['failStorage', 'failInsert'])('does not report success when saving fails (%s), and collects the same portrait free on retry', async (failure) => {
    const supabase = new FakeSupabase();
    const fake = await new FakeWaveSpeed().init();
    const booth = await makeBooth({ archive: supabase.archive(), fake });
    supabase[failure] = true;
    const photo = await makePhoto({ color: '#445566' });
    const created = await (await start(booth, { photo, session: 'visit-retry-0000001', requestId: 'request-0000000001' })).json();
    const failed = await finish(booth, created.id);
    expect(failed.status).toBe('failed');
    expect(failed.error).toBe('failed');
    expect((await booth.get(`/api/generations/${created.id}/image`)).status).toBe(409); // nothing to collect
    expect(supabase.objects.size).toBe(0);
    expect(supabase.rows).toHaveLength(0);

    supabase[failure] = false;
    const retry = await (await start(booth, { photo, session: 'visit-retry-0000001', requestId: 'request-0000000002' })).json();
    const done = await finish(booth, retry.id);
    expect(done.status).toBe('succeeded');
    expect(supabase.objects.size).toBe(1);
    expect(supabase.rows).toHaveLength(1);
    expect(fake.submits).toHaveLength(1); // the paid task was collected again, not bought again
  });

  it('never archives a sample, and its QR link is only a temporary file', async () => {
    const supabase = new FakeSupabase();
    const booth = await makeBooth({ paid: false, archive: supabase.archive(), ...download });
    const created = await (await start(booth)).json();
    const job = await finish(booth, created.id);
    expect(job.status).toBe('succeeded');
    expect(job.placeholder).toBe(true);
    expect(supabase.requests).toHaveLength(0);

    const link = await (await booth.post(`/api/generations/${created.id}/link`)).json();
    const path = new URL(link.url).pathname;
    const page = await fetch(`${booth.base}${path}`);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('Demo sample');
    // The archive is only asked about the link, never written to
    expect(supabase.requests.filter((r) => r.method !== 'GET')).toHaveLength(0);
    expect(supabase.rows).toHaveLength(0);
  });

  it('answers 503, not "expired", when the archive cannot be asked, and makes no link', async () => {
    const supabase = new FakeSupabase();
    const booth = await makeBooth({ archive: supabase.archive(), ...download });
    const created = await (await start(booth)).json();
    await finish(booth, created.id);
    const link = await (await booth.post(`/api/generations/${created.id}/link`)).json();
    const path = new URL(link.url).pathname;

    supabase.failDatabase = true;
    expect((await fetch(`${booth.base}${path}`)).status).toBe(503);
    expect((await fetch(`${booth.base}${path}/photo.png`)).status).toBe(503);
    const refused = await booth.post(`/api/generations/${created.id}/link`);
    expect(refused.status).toBe(503);
    expect(JSON.stringify(await refused.json())).not.toContain('SECRET');
  });

});

describe('paid generation needs a working archive', () => {
  const needed = /portrait archive/;

  it('refuses to start with paid generation on and no Supabase set up', async () => {
    await expect(makeBooth({ archive: null })).rejects.toThrow(needed);
    const settings = loadSettings(
      { aiProvider: 'wavespeed', paidGenerationEnabled: true, wavespeedApiKey: 'k'.repeat(30), kioskToken: 't'.repeat(40), supabaseUrl: '', supabaseServiceKey: '' },
      { envFile: null },
    );
    await expect(startApi({ port: 0, settings })).rejects.toThrow(needed); // before any port is opened
    expect(String((await startApi({ port: 0, settings }).catch((e) => e)).message)).not.toContain('k'.repeat(30));
  });

  it('starts, but offers no paid generation, when the switch is off and there is no Supabase', async () => {
    const booth = await makeBooth({ archive: null, paidGenerationEnabled: false });
    const health = await (await booth.get('/api/health')).json();
    expect(health).toMatchObject({ provider: 'wavespeed', paid_generation: false, archive: false });
    expect((await start(booth)).status).toBe(503);
    expect(booth.fake.submits).toHaveLength(0);
  });

  it('keeps paid generation off by default', () => {
    const saved = process.env.PAID_GENERATION_ENABLED;
    delete process.env.PAID_GENERATION_ENABLED;
    try {
      expect(loadSettings({}, { envFile: null }).paidGenerationEnabled).toBe(false);
    } finally {
      if (saved !== undefined) process.env.PAID_GENERATION_ENABLED = saved;
    }
  });

  it('works with a healthy archive', async () => {
    const booth = await makeBooth({ archive: new FakeSupabase().archive() });
    expect(await (await booth.get('/api/health')).json()).toMatchObject({ paid_generation: true, archive: true });
  });

  // Each of these is "Supabase is there but cannot be used": the request is refused before
  // anything is reserved or sent to the AI, so no credit is spent
  const broken = {
    'the table is down': (supabase) => (supabase.failDatabase = true),
    'Supabase cannot be reached': (supabase) => (supabase.unreachable = true),
    'the storage service is down': (supabase) => (supabase.failBucket = true),
    'the bucket does not exist': (supabase) => (supabase.bucketMissing = true),
    'the bucket is public': (supabase) => (supabase.bucketPublic = true),
  };

  it.each(Object.keys(broken))('rejects a paid generation before spending anything when %s', async (name) => {
    const supabase = new FakeSupabase();
    const ledger = { reserve: vi.fn(), resumableTask: vi.fn(), update: vi.fn(), taskId: vi.fn(), close: vi.fn() };
    const booth = await makeBooth({ archive: supabase.archive(), ledger });
    broken[name](supabase);

    const refused = await start(booth);
    expect(refused.status).toBe(503);
    expect((await refused.json()).detail.code).toBe('unavailable');
    expect(booth.fake.submits).toHaveLength(0);
    expect(booth.fake.polls).toBe(0);
    expect(ledger.reserve).not.toHaveBeenCalled();
    expect(ledger.resumableTask).not.toHaveBeenCalled();
    expect(supabase.objects.size).toBe(0);
    expect(supabase.rows).toHaveLength(0);

    // The tablet is told before a visitor poses, and the details stay private
    const health = await (await booth.get('/api/health')).json();
    expect(health).toMatchObject({ paid_generation: false, archive: false });
    expect(JSON.stringify(health)).not.toContain('SECRET');
  });

  it('accepts paid generation again as soon as the archive is back', async () => {
    const supabase = new FakeSupabase();
    const booth = await makeBooth({ archive: supabase.archive() });
    supabase.failDatabase = true;
    expect((await start(booth)).status).toBe(503);
    supabase.failDatabase = false;
    const created = await start(booth);
    expect(created.status).toBe(202);
    expect((await finish(booth, (await created.json()).id)).status).toBe('succeeded');
    expect(supabase.rows).toHaveLength(1);
  });

  it('does not ask Supabase when no real AI is used', async () => {
    const supabase = new FakeSupabase();
    const booth = await makeBooth({ paid: false, archive: supabase.archive() });
    supabase.unreachable = true;
    expect((await start(booth)).status).toBe(202);
    expect((await (await booth.get('/api/health')).json()).provider).toBe('mock');
    expect(supabase.requests).toHaveLength(0);
  });
});

describe('Render setup', () => {
  const yaml = readFileSync(new URL('../../../render.yaml', import.meta.url), 'utf8');

  it('runs the Node API, checks its health and keeps paid generation off', () => {
    expect(yaml).toContain('runtime: node');
    expect(yaml).toContain('startCommand: node backend/server/index.js');
    expect(yaml).toContain('healthCheckPath: /api/health');
    expect(yaml).toMatch(/key: PAID_GENERATION_ENABLED\s+value: "false"/);
    expect(yaml).toMatch(/key: HOST\s+value: 0\.0\.0\.0/);
    expect(yaml).toMatch(/key: NODE_VERSION\s+value: 22\./);
  });

  it('holds no secret value, and does not list the paid key', () => {
    expect(yaml).not.toContain('WAVESPEED_API_KEY');
    for (const name of ['KIOSK_TOKEN', 'SUPABASE_URL', 'SUPABASE_SERVICE_KEY', 'PUBLIC_BASE_URL']) {
      expect(yaml).toMatch(new RegExp(`key: ${name}\\s+sync: false`));
    }
  });

  it('listens on all interfaces on Render or when HOST says so, and only here otherwise', () => {
    const saved = { HOST: process.env.HOST, RENDER: process.env.RENDER };
    try {
      delete process.env.HOST;
      delete process.env.RENDER;
      expect(defaultHost()).toBe('127.0.0.1');
      process.env.RENDER = 'true';
      expect(defaultHost()).toBe('0.0.0.0');
      process.env.HOST = '0.0.0.0';
      expect(defaultHost()).toBe('0.0.0.0');
    } finally {
      for (const [name, value] of Object.entries(saved)) value === undefined ? delete process.env[name] : (process.env[name] = value);
    }
  });
});

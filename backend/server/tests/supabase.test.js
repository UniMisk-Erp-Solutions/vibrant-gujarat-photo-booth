// The Supabase usage log, tested against a fake. No test reaches the network.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { Ledger, LedgerUnavailable, LimitReached } from '../ledger.js';
import { SupabaseLedger } from '../ledgerSupabase.js';
import { makeBooth, makePhoto, start } from './helpers.js';

const URL_ = 'https://project.example.test';
const KEY = 'supabase-service-key-SECRET-0123456789';
const LIMITS = { maxAttemptsPerPhoto: 2, dailyGenerationLimit: 20, perMinuteLimit: 4, maxConcurrentGenerations: 2, jobTimeoutSeconds: 150 };

class FakeSupabase {
  requests = [];
  reserveResult = { id: 7 };
  rows = [];
  status = 200;

  fetch = async (url, init = {}) => {
    const address = new URL(String(url));
    this.requests.push({ url: address, init, body: init.body ? JSON.parse(init.body) : undefined });
    if (this.status !== 200) return Response.json({ message: 'SECRET detail' }, { status: this.status });
    if (address.pathname.endsWith('/rpc/reserve_attempt')) return Response.json(this.reserveResult);
    if (init.method === 'PATCH') return new Response(null, { status: 204 });
    return Response.json(this.rows);
  };
}

const reserve = (ledger) =>
  ledger.reserve({ requestId: 'r1', fingerprint: 'f'.repeat(64), templateId: 'asiaticLion', provider: 'wavespeed', billable: true, settings: LIMITS, sessionId: 'visit-1' });

describe('SupabaseLedger', () => {
  it('returns the new row and sends the limits', async () => {
    const fake = new FakeSupabase();
    const ledger = new SupabaseLedger(URL_, KEY, fake.fetch);
    expect(await reserve(ledger)).toBe(7);
    expect(fake.requests[0].body).toMatchObject({ p_daily: 20, p_billable: 1, p_session_id: 'visit-1' });
    expect(fake.requests[0].init.headers.apikey).toBe(KEY);
  });

  it.each(['visit', 'photo', 'daily', 'minute', 'concurrent'])('names the %s limit when it refuses', async (limit) => {
    const fake = new FakeSupabase();
    fake.reserveResult = { limit };
    await expect(reserve(new SupabaseLedger(URL_, KEY, fake.fetch))).rejects.toMatchObject({ limit });
    await expect(reserve(new SupabaseLedger(URL_, KEY, fake.fetch))).rejects.toBeInstanceOf(LimitReached);
  });

  it('sends only what an update was given', async () => {
    const fake = new FakeSupabase();
    const ledger = new SupabaseLedger(URL_, KEY, fake.fetch);
    await ledger.update(7, 'submitted', { taskId: 'task-1' });
    expect(fake.requests[0].body).toMatchObject({ task_id: 'task-1', finished: null });
    expect(fake.requests[0].body).not.toHaveProperty('billable');
    await ledger.update(7, 'failed', { error: 'http_400', billable: false });
    expect(fake.requests[1].body).toMatchObject({ billable: 0, error: 'http_400' });
    expect(fake.requests[1].body.finished).not.toBeNull();
    expect(fake.requests[1].body).not.toHaveProperty('task_id');
  });

  it('finds a resumable task or none', async () => {
    const fake = new FakeSupabase();
    const ledger = new SupabaseLedger(URL_, KEY, fake.fetch);
    expect(await ledger.resumableTask('f'.repeat(64))).toBeNull();
    fake.rows = [{ id: 3, task_id: 'task-9' }];
    expect((await ledger.resumableTask('f'.repeat(64))).task_id).toBe('task-9');
    expect(fake.requests.at(-1).url.searchParams.get('status')).toBe('in.(submitted,succeeded)');
  });

  it('stops a reservation when the log is down, without leaking detail', async () => {
    const fake = new FakeSupabase();
    fake.status = 503;
    const error = await reserve(new SupabaseLedger(URL_, KEY, fake.fetch)).catch((e) => e);
    expect(error).toBeInstanceOf(LedgerUnavailable);
    expect(error.message).not.toContain('SECRET');
    expect(error.message).not.toContain(KEY);
  });

  it('does not stop the portrait when an update fails', async () => {
    const fake = new FakeSupabase();
    fake.status = 500;
    await expect(new SupabaseLedger(URL_, KEY, fake.fetch).update(7, 'succeeded')).resolves.toBeUndefined();
  });

  it('answers unavailable, and starts nothing paid, when the log is down', async () => {
    const down = new FakeSupabase();
    down.status = 503;
    const booth = await makeBooth({ ledger: new SupabaseLedger(URL_, KEY, down.fetch) });
    const response = await start(booth, { photo: await makePhoto() });
    expect(response.status).toBe(503);
    expect((await response.json()).detail.code).toBe('unavailable');
    expect(booth.fake.submits).toHaveLength(0);
  });

  it('is used for the usage log when the booth is given it', async () => {
    const log = new FakeSupabase();
    const booth = await makeBooth({ ledger: new SupabaseLedger(URL_, KEY, log.fetch) });
    expect((await start(booth)).status).toBe(202);
    expect(log.requests.some((r) => r.url.pathname.endsWith('/rpc/reserve_attempt'))).toBe(true);
  });
});

describe('Ledger (SQLite)', () => {
  it('adds the visit column to an older usage log', async () => {
    const { DatabaseSync } = await import('node:sqlite');
    const path = join(mkdtempSync(join(tmpdir(), 'old-log-')), 'old.db');
    const old = new DatabaseSync(path);
    old.exec('CREATE TABLE attempts (id INTEGER PRIMARY KEY, request_id TEXT)');
    old.close();
    new Ledger(path).close();
    const check = new DatabaseSync(path);
    expect(check.prepare('PRAGMA table_info(attempts)').all().map((r) => r.name)).toContain('session_id');
    check.close();
  });
});

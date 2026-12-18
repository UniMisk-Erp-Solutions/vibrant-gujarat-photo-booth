// A fake Supabase (database API and Storage) and a booth handler for the Edge Function tests.
// No test reaches the network.
import { randomUUID } from 'node:crypto';

import { createHandler } from '../../../supabase/functions/booth/app.js';
import { loadSettings } from '../../../supabase/functions/booth/config.js';
import { SupabaseStore } from '../../../supabase/functions/booth/supabase.js';
import { WaveSpeedClient } from '../../../supabase/functions/booth/wavespeed.js';
import { FakeWaveSpeed, FAKE_KEY, makePhoto, PAIRING_CODE } from './helpers.js';

export const URL_ = 'https://project.example.test';
export const SERVICE_KEY = 'supabase-service-key-SECRET-0123456789';
export const BOOTH = 'https://booth.example.test';
const BUCKET = 'portraits';

const matches = (row, params) => {
  for (const [name, raw] of params) {
    if (['select', 'order', 'limit'].includes(name)) continue;
    const value = row[name];
    if (raw.startsWith('eq.')) {
      if (String(value) !== raw.slice(3)) return false;
    } else if (raw.startsWith('neq.')) {
      if (String(value) === raw.slice(4)) return false;
    } else if (raw.startsWith('in.(')) {
      if (!raw.slice(4, -1).split(',').includes(String(value))) return false;
    } else if (raw === 'not.is.null') {
      if (value === null || value === undefined) return false;
    } else if (raw.startsWith('gt.')) {
      const bound = raw.slice(3);
      if (!(Number.isNaN(Number(bound)) ? Date.parse(value) > Date.parse(bound) : Number(value) > Number(bound))) return false;
    } else if (raw.startsWith('lt.')) {
      if (!(Date.parse(value) < Date.parse(raw.slice(3)))) return false;
    }
  }
  return true;
};

export class FakeEdgeSupabase {
  objects = new Map();
  tables = { attempts: [], jobs: [], portraits: [] };
  requests = [];
  reserveLimit = null; // e.g. 'visit': reserve_attempt refuses
  reserveCalls = 0;
  failStorage = false;
  failInsert = false;
  failJobs = false;
  bucketPublic = false;
  bucketMissing = false;
  nextAttempt = 1;

  fetch = async (url, init = {}) => {
    const address = new URL(String(url));
    const method = init.method ?? 'GET';
    this.requests.push({ method, path: address.pathname, headers: init.headers, search: address.search });
    const fail = () => Response.json({ message: 'SECRET detail' }, { status: 500 });

    if (address.pathname === `/storage/v1/bucket/${BUCKET}`) {
      if (this.bucketMissing) return Response.json({}, { status: 404 });
      return Response.json({ id: BUCKET, public: this.bucketPublic });
    }
    const prefix = `/storage/v1/object/${BUCKET}/`;
    if (address.pathname.startsWith(prefix)) {
      const path = address.pathname.slice(prefix.length);
      if (method === 'POST') {
        if (this.failStorage) return fail();
        this.objects.set(path, new Uint8Array(init.body));
        return Response.json({ Key: path });
      }
      if (method === 'DELETE') {
        this.objects.delete(path);
        return Response.json({});
      }
      return this.objects.has(path) ? new Response(this.objects.get(path)) : Response.json({}, { status: 404 });
    }
    if (address.pathname === '/rest/v1/rpc/reserve_attempt') {
      this.reserveCalls += 1;
      const body = JSON.parse(init.body);
      if (this.reserveLimit) return Response.json({ limit: this.reserveLimit });
      const row = { id: this.nextAttempt++, request_id: body.p_request_id, fingerprint: body.p_fingerprint, status: 'reserved', task_id: null, created: Date.now() / 1000, billable: body.p_billable, session_id: body.p_session_id };
      this.tables.attempts.push(row);
      return Response.json({ id: row.id });
    }
    const table = address.pathname.replace('/rest/v1/', '');
    if (this.tables[table]) {
      if (this.failJobs && table === 'jobs') return fail();
      const rows = this.tables[table];
      const found = rows.filter((row) => matches(row, address.searchParams));
      if (method === 'GET') {
        const sorted = found.toSorted((a, b) => String(b.created_at ?? b.id).localeCompare(String(a.created_at ?? a.id)));
        return Response.json(sorted.slice(0, Number(address.searchParams.get('limit') ?? 1000)).map((row) => ({ ...row })));
      }
      if (method === 'POST') {
        if (table === 'portraits' && this.failInsert) return fail();
        const row = { created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...JSON.parse(init.body) };
        rows.push(row);
        return new Response(null, { status: 201 });
      }
      if (method === 'PATCH') {
        for (const row of found) Object.assign(row, JSON.parse(init.body));
        return init.headers?.Prefer === 'return=representation' ? Response.json(found.map((row) => ({ id: row.id }))) : new Response(null, { status: 204 });
      }
      if (method === 'DELETE') {
        this.tables[table] = rows.filter((row) => !found.includes(row));
        return new Response(null, { status: 204 });
      }
    }
    return Response.json({}, { status: 404 });
  };

  store = () => new SupabaseStore(URL_, SERVICE_KEY, this.fetch, { trustOkMs: 0, trustFailedMs: 0 });
}

/** A booth handler with a fake WaveSpeed and a fake Supabase. `paired` sends the pairing cookie. */
export async function makeEdge({ paid = true, paired = true, fake = null, supabase = null, ...overrides } = {}) {
  fake ??= await new FakeWaveSpeed().init();
  supabase ??= new FakeEdgeSupabase();
  const values = {
    PAID_GENERATION_ENABLED: paid ? 'true' : 'false',
    WAVESPEED_API_KEY: FAKE_KEY,
    KIOSK_TOKEN: PAIRING_CODE,
    SUPABASE_URL: URL_,
    SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
    PUBLIC_BASE_URL: BOOTH,
    ...overrides,
  };
  const settings = loadSettings((name) => values[name]);
  const handler = createHandler(settings, { client: new WaveSpeedClient(FAKE_KEY, fake.fetch), store: supabase.store() });

  const { hmacHex } = await import('../../../supabase/functions/booth/util.js');
  const cookie = paired ? `kiosk=${await hmacHex(PAIRING_CODE, 'vibrant-gujarat-kiosk-v1')}` : '';
  const edge = {
    fake,
    supabase,
    settings,
    handler,
    cookie,
    request: (path, { method = 'GET', headers = {}, body } = {}) =>
      handler(new Request(`${BOOTH}/functions/v1/booth${path}`, { method, body, headers: { ...(cookie ? { cookie } : {}), ...headers } })),
    get: (path, options) => edge.request(path, options),
    post: (path, options) => edge.request(path, { method: 'POST', ...options }),
    delete: (path, options) => edge.request(path, { method: 'DELETE', ...options }),
  };
  return edge;
}

export async function startEdge(edge, { photo, template = 'asiaticLion', requestId = 'request-0000000001', session, ...headers } = {}) {
  return edge.post('/api/generations', {
    body: photo ?? (await makePhoto({ width: 720, height: 1080 })),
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

/** Checks the job until it is no longer processing (each check also moves it forward). */
export async function settle(edge, jobId, tries = 40) {
  for (let i = 0; i < tries; i++) {
    const job = await (await edge.get(`/api/generations/${jobId}`)).json();
    if (job.status !== 'processing') return job;
  }
  throw new Error('job did not finish');
}

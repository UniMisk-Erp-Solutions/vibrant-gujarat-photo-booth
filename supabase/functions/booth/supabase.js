// Everything the booth keeps in Supabase, over its web APIs (portable: no Node modules):
//
//  - the usage log and spending limits (table `attempts`, function `reserve_attempt`)
//  - the generation jobs (table `jobs`, see backend/supabase/edge.sql): a function keeps nothing
//    in memory between calls, so a job's state lives here
//  - the permanent portrait archive (private bucket and table `portraits`), including the
//    time-limited QR download links
//
// The service key never leaves the function. A row holds no photograph of the visitor, no URL
// and no key; only short reasons are ever reported from here.
import { BUCKET } from './output.js';
import { hmac, sha256Hex, toBase64Url } from './util.js';

const TIMEOUT_MS = 15_000;
const UPLOAD_TIMEOUT_MS = 25_000;
const CHECK_TIMEOUT_MS = 8_000;
const TRUST_OK_MS = 15_000;
const TRUST_FAILED_MS = 2_000;
const OPEN = ['reserved', 'submitted', 'uncertain'];
const EXTENSIONS = { 'image/png': 'png', 'image/jpeg': 'jpg' };
export const TOKEN = /^[A-Za-z0-9_-]{32,64}$/;

// The usage log or the job table could not be used
export class Unavailable extends Error {}
export class LimitReached extends Error {
  constructor(limit) {
    super(limit);
    this.limit = limit;
  }
}
/** The archive could not store or read something. Only a short reason is kept. */
export class ArchiveFailed extends Error {
  constructor(reason) {
    super(reason);
    this.name = 'ArchiveFailed';
  }
}

export class SupabaseStore {
  #rest;
  #storage;
  #bucketInfo;
  #headers;
  #fetch;
  #trust;
  #state = null;
  #checking = null;

  constructor(url, serviceKey, fetchImpl = globalThis.fetch, { trustOkMs = TRUST_OK_MS, trustFailedMs = TRUST_FAILED_MS } = {}) {
    const base = url.replace(/\/+$/, '');
    this.#rest = `${base}/rest/v1`;
    this.#storage = `${base}/storage/v1/object`;
    this.#bucketInfo = `${base}/storage/v1/bucket/${BUCKET}`;
    this.#trust = { ok: trustOkMs, failed: trustFailedMs };
    this.#headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
    this.#fetch = fetchImpl;
  }

  /** One retry for a dropped connection or a server error. Never reports a body or URL. */
  async #call(what, address, init = {}, timeout = TIMEOUT_MS, Failure = Unavailable) {
    for (const attempt of [1, 2]) {
      let response;
      try {
        response = await this.#fetch(address, { ...init, headers: { ...this.#headers, ...init.headers }, signal: AbortSignal.timeout(timeout) });
      } catch (error) {
        if (attempt === 2) throw new Failure(`${what}_${error?.name ?? 'Error'}`);
        continue;
      }
      if (response.status >= 500 && attempt === 1) continue;
      if (!response.ok) throw new Failure(`${what}_http_${response.status}`);
      return response;
    }
    throw new Failure(`${what}_unreachable`);
  }

  async #rows(what, method, path, { params, json, prefer } = {}) {
    const query = params ? `?${new URLSearchParams(params)}` : '';
    const response = await this.#call(what, `${this.#rest}${path}${query}`, {
      method,
      headers: { ...(json !== undefined && { 'Content-Type': 'application/json' }), ...(prefer && { Prefer: prefer }) },
      body: json === undefined ? undefined : JSON.stringify(json),
    });
    // A write that returns nothing (201 or 204) has no body to read
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }

  // ---- usage log -------------------------------------------------------------------

  /** A paid task already submitted for this photo in the last hour. */
  async resumableTask(fingerprint) {
    const rows = await this.#rows('ledger', 'GET', '/attempts', {
      params: {
        fingerprint: `eq.${fingerprint}`,
        task_id: 'not.is.null',
        status: 'in.(submitted,succeeded)',
        created: `gt.${Date.now() / 1000 - 3600}`,
        order: 'id.desc',
        limit: '1',
      },
    });
    return rows[0] ?? null;
  }

  /** Checks every limit and records the attempt, as one transaction (database function). */
  async reserve({ requestId, fingerprint, templateId, sessionId, settings }) {
    const result = await this.#rows('ledger', 'POST', '/rpc/reserve_attempt', {
      json: {
        p_request_id: requestId,
        p_fingerprint: fingerprint,
        p_template_id: templateId,
        p_provider: 'wavespeed',
        p_billable: 1,
        p_session_id: sessionId,
        p_max_attempts_per_photo: settings.maxAttemptsPerPhoto,
        p_daily: settings.dailyGenerationLimit,
        p_per_minute: settings.perMinuteLimit,
        p_max_concurrent: settings.maxConcurrentGenerations,
        p_job_timeout: settings.jobTimeoutSeconds,
      },
    });
    if ('limit' in result) throw new LimitReached(result.limit);
    return Number(result.id);
  }

  async updateAttempt(attemptId, status, { taskId = null, error = null, billable = null } = {}) {
    const body = { status, error, finished: OPEN.includes(status) ? null : Date.now() / 1000 };
    if (taskId !== null) body.task_id = taskId;
    if (billable !== null) body.billable = billable ? 1 : 0;
    try {
      await this.#rows('ledger', 'PATCH', '/attempts', { params: { id: `eq.${attemptId}` }, json: body });
    } catch (failure) {
      // The portrait must still be delivered. The row stays as it was, which only makes the
      // limits stricter, never looser.
      if (!(failure instanceof Unavailable)) throw failure;
    }
  }

  async attemptTaskId(attemptId) {
    try {
      const rows = await this.#rows('ledger', 'GET', '/attempts', { params: { id: `eq.${attemptId}`, select: 'task_id' } });
      return rows[0]?.task_id ?? null;
    } catch (failure) {
      if (failure instanceof Unavailable) return null;
      throw failure;
    }
  }

  // ---- jobs ------------------------------------------------------------------------

  async #jobQuery(params) {
    const rows = await this.#rows('jobs', 'GET', '/jobs', { params: { order: 'created_at.desc', limit: '1', ...params } });
    return rows[0] ?? null;
  }

  jobByRequest = (requestId) => this.#jobQuery({ request_id: `eq.${requestId}` });
  liveJobByFingerprint = (fingerprint) => this.#jobQuery({ fingerprint: `eq.${fingerprint}`, status: 'neq.failed' });
  liveJobBySession = (sessionId) => this.#jobQuery({ session_id: `eq.${sessionId}`, status: 'neq.failed' });
  getJob = (id) => this.#jobQuery({ id: `eq.${id}` });

  async insertJob(job) {
    await this.#rows('jobs', 'POST', '/jobs', { json: job, prefer: 'return=minimal' });
  }

  async patchJob(id, patch) {
    await this.#rows('jobs', 'PATCH', '/jobs', { params: { id: `eq.${id}` }, json: { ...patch, updated_at: new Date().toISOString() } });
  }

  /**
   * Takes the job for finishing, so that two polls at the same moment do not both save the
   * portrait. A job stuck "finishing" for over a minute (the function that took it stopped)
   * can be taken again. True if this call got it.
   */
  async claimJob(id) {
    const take = async (params) => {
      const rows = await this.#rows('jobs', 'PATCH', '/jobs', {
        params: { id: `eq.${id}`, ...params },
        json: { status: 'finishing', updated_at: new Date().toISOString() },
        prefer: 'return=representation',
      });
      return rows.length === 1;
    };
    if (await take({ status: 'eq.processing' })) return true;
    return take({ status: 'eq.finishing', updated_at: `lt.${new Date(Date.now() - 60_000).toISOString()}` });
  }

  async deleteJob(id) {
    await this.#rows('jobs', 'DELETE', '/jobs', { params: { id: `eq.${id}` } });
  }

  // ---- permanent archive -----------------------------------------------------------

  /** Throws ArchiveFailed unless the bucket exists and is private and the table can be read. */
  async check() {
    const response = await this.#call('bucket', this.#bucketInfo, {}, CHECK_TIMEOUT_MS, ArchiveFailed);
    const bucket = await response.json().catch(() => null);
    if (!bucket || bucket.public !== false) throw new ArchiveFailed('bucket_not_private');
    await this.#call('table', `${this.#rest}/portraits?${new URLSearchParams({ select: 'id', limit: '1' })}`, {}, CHECK_TIMEOUT_MS, ArchiveFailed);
  }

  /** True when the archive works. Trusted briefly (longer when good) so each call need not ask. */
  ready() {
    const fresh = this.#state && Date.now() - this.#state.at < (this.#state.ok ? this.#trust.ok : this.#trust.failed);
    if (fresh) return Promise.resolve(this.#state.ok);
    this.#checking ??= this.check()
      .then(
        () => true,
        () => false,
      )
      .then((ok) => {
        this.#state = { ok, at: Date.now() };
        this.#checking = null;
        return ok;
      });
    return this.#checking;
  }

  /** Stores one portrait for good and returns its ID. Throws ArchiveFailed if image or row fail. */
  async save({ image, mediaType, templateId, experience, people, sessionId, requestId, attemptId }) {
    const extension = EXTENSIONS[mediaType];
    if (!extension || !(image instanceof Uint8Array) || image.length === 0) throw new ArchiveFailed('bad_image');
    const id = crypto.randomUUID();
    const now = new Date();
    // Year/month folders and a random name: nothing about the visitor is in the path
    const path = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${id}.${extension}`;
    await this.#call(
      'upload',
      `${this.#storage}/${BUCKET}/${path}`,
      { method: 'POST', headers: { 'Content-Type': mediaType, 'x-upsert': 'false' }, body: image },
      UPLOAD_TIMEOUT_MS,
      ArchiveFailed,
    );
    try {
      await this.#call(
        'insert',
        `${this.#rest}/portraits`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({
            id,
            attempt_id: attemptId ?? null,
            request_id: requestId ?? null,
            session_id: sessionId || null,
            template_id: templateId,
            experience,
            people,
            provider: 'wavespeed',
            storage_path: path,
            content_type: mediaType,
            size_bytes: image.length,
          }),
        },
        TIMEOUT_MS,
        ArchiveFailed,
      );
    } catch (failure) {
      // The image has no row, so it is not part of the archive: do not leave it behind
      await this.#call('cleanup', `${this.#storage}/${BUCKET}/${path}`, { method: 'DELETE' }, TIMEOUT_MS, ArchiveFailed).catch(() => undefined);
      throw failure;
    }
    return id;
  }

  async #portrait(id) {
    const response = await this.#call('lookup', `${this.#rest}/portraits?${new URLSearchParams({ id: `eq.${id}`, select: 'storage_path,content_type,download_expires_at', limit: '1' })}`, {}, TIMEOUT_MS, ArchiveFailed);
    return (await response.json())[0] ?? null;
  }

  async #object(path) {
    const response = await this.#call('read', `${this.#storage}/${BUCKET}/${path}`, {}, UPLOAD_TIMEOUT_MS, ArchiveFailed);
    return new Uint8Array(await response.arrayBuffer());
  }

  /** The portrait's bytes and type for the kiosk, or null. */
  async portraitImage(id) {
    const row = await this.#portrait(id);
    return row ? { bytes: await this.#object(row.storage_path), mediaType: row.content_type } : null;
  }

  /**
   * A download link for a portrait: [token, the time it stops working in seconds]. The token is
   * derived from the portrait's ID with a server secret, so asking again gives the same link for
   * as long as it works, yet it cannot be guessed. Only the token's hash is stored.
   */
  async createLink(portraitId, ttlSeconds, secret) {
    const token = toBase64Url(await hmac(secret, `download-link:${portraitId}`));
    const row = await this.#portrait(portraitId);
    if (!row) throw new ArchiveFailed('link_no_portrait');
    const current = row.download_expires_at ? Date.parse(row.download_expires_at) / 1000 : 0;
    if (current > Date.now() / 1000) return [token, current];
    const expires = Date.now() / 1000 + ttlSeconds;
    const response = await this.#call(
      'link',
      `${this.#rest}/portraits?${new URLSearchParams({ id: `eq.${portraitId}`, select: 'id' })}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({ download_token_hash: await sha256Hex(token), download_expires_at: new Date(expires * 1000).toISOString() }),
      },
      TIMEOUT_MS,
      ArchiveFailed,
    );
    if ((await response.json()).length !== 1) throw new ArchiveFailed('link_no_portrait');
    return [token, expires];
  }

  async #findByToken(token) {
    if (!TOKEN.test(token)) return null;
    const response = await this.#call(
      'lookup',
      `${this.#rest}/portraits?${new URLSearchParams({
        download_token_hash: `eq.${await sha256Hex(token)}`,
        download_expires_at: `gt.${new Date().toISOString()}`,
        select: 'storage_path,content_type,download_expires_at',
        limit: '1',
      })}`,
      {},
      TIMEOUT_MS,
      ArchiveFailed,
    );
    const [row] = await response.json();
    // Checked again here, so the rule does not rest on the database filter alone
    if (!row || !(Date.parse(row.download_expires_at) > Date.now())) return null;
    return row;
  }

  /** Seconds until the link stops working, or null if it has expired or never existed. */
  async linkExpiry(token) {
    const row = await this.#findByToken(token);
    return row ? Date.parse(row.download_expires_at) / 1000 : null;
  }

  /** The portrait's bytes while the link works, otherwise null. */
  async linkImage(token) {
    const row = await this.#findByToken(token);
    return row ? this.#object(row.storage_path) : null;
  }
}

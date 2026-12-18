// The permanent archive of finished portraits, in Supabase.
//
// Every real AI portrait is written to the private Storage bucket `portraits` and
// described by one row in the `portraits` table, whether or not the visitor ever
// downloads it. Nothing here ever deletes an archived portrait: when a QR link runs
// out only its token hash and expiry stop matching.
//
// The same archive serves the QR download pages (see download.js): the backend
// looks the link up by the hash of its token and streams the image from the private
// bucket, so no Supabase address or key ever reaches a visitor's phone.
//
// The secret key lives only in backend/.env (or the host's environment variables).
// A row holds no photograph of the visitor, no URL and no key. The original photo
// is never written here: it exists in memory only.
import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { TOKEN } from './shares.js';

export const BUCKET = 'portraits';
const TIMEOUT_MS = 20_000;
const CHECK_TIMEOUT_MS = 8_000;
// How long a good or a bad answer to "is the archive working?" is trusted
const TRUST_OK_MS = 15_000;
const TRUST_FAILED_MS = 2_000;
const EXTENSIONS = { 'image/png': 'png', 'image/jpeg': 'jpg' };

/** The archive could not store or read something. Only a short reason is kept. */
export class ArchiveFailed extends Error {
  constructor(reason) {
    super(reason);
    this.name = 'ArchiveFailed';
  }
}

const hashOf = (token) => createHash('sha256').update(token).digest('hex');

export class PortraitArchive {
  #rest;
  #storage;
  #bucketInfo;
  #headers;
  #fetch;
  #trust;
  #state = null; // { ok, at }
  #checking = null; // a check already under way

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
  async #call(what, address, init = {}, timeout = TIMEOUT_MS) {
    for (const attempt of [1, 2]) {
      let response;
      try {
        response = await this.#fetch(address, {
          ...init,
          headers: { ...this.#headers, ...init.headers },
          signal: AbortSignal.timeout(timeout),
        });
      } catch (error) {
        if (attempt === 2) throw new ArchiveFailed(`${what}_${error?.name ?? 'Error'}`);
        continue;
      }
      if (response.status >= 500 && attempt === 1) continue;
      if (!response.ok) throw new ArchiveFailed(`${what}_http_${response.status}`);
      return response;
    }
    throw new ArchiveFailed(`${what}_unreachable`);
  }

  /**
   * Throws ArchiveFailed unless the archive can really be used right now: the bucket
   * exists and is private, and the table can be read. Nothing is written.
   */
  async check() {
    const response = await this.#call('bucket', this.#bucketInfo, {}, CHECK_TIMEOUT_MS);
    const bucket = await response.json().catch(() => null);
    // A public bucket would expose every portrait: treat it as not set up
    if (!bucket || bucket.public !== false) throw new ArchiveFailed('bucket_not_private');
    await this.#call('table', `${this.#rest}/portraits?${new URLSearchParams({ select: 'id', limit: '1' })}`, {}, CHECK_TIMEOUT_MS);
  }

  /**
   * True when the archive works. The answer is trusted briefly (longer when good), so
   * every request does not ask Supabase, yet an outage is noticed within seconds.
   */
  ready() {
    const trust = this.#state && Date.now() - this.#state.at < (this.#state.ok ? this.#trust.ok : this.#trust.failed);
    if (trust) return Promise.resolve(this.#state.ok);
    this.#checking ??= this.check().then(
      () => true,
      () => false,
    ).then((ok) => {
      this.#state = { ok, at: Date.now() };
      this.#checking = null;
      return ok;
    });
    return this.#checking;
  }

  /**
   * Stores one portrait for good and returns its ID. Throws ArchiveFailed if either
   * the image or its row could not be saved; the portrait is then not a success.
   */
  async save({ image, mediaType, templateId, experience, people, sessionId, requestId, attemptId, provider, placeholder }) {
    // A sample is never a visitor's portrait
    if (placeholder || provider !== 'wavespeed') throw new ArchiveFailed('sample_not_archived');
    const extension = EXTENSIONS[mediaType];
    if (!extension || !Buffer.isBuffer(image) || image.length === 0) throw new ArchiveFailed('bad_image');

    const id = randomUUID();
    const now = new Date();
    // Year/month folders and a random name: nothing about the visitor is in the path
    const path = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${id}.${extension}`;

    await this.#call('upload', `${this.#storage}/${BUCKET}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': mediaType, 'x-upsert': 'false' },
      body: image,
    });

    try {
      await this.#call('insert', `${this.#rest}/portraits`, {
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
          provider,
          storage_path: path,
          content_type: mediaType,
          size_bytes: image.length,
        }),
      });
    } catch (failure) {
      // The image has no row, so it is not part of the archive: do not leave it behind
      await this.#call('cleanup', `${this.#storage}/${BUCKET}/${path}`, { method: 'DELETE' }).catch(() => undefined);
      throw failure;
    }
    return id;
  }

  /**
   * Gives a portrait a download link that works for `ttlSeconds` and returns
   * [token, the time it stops working in seconds]. Only the token's hash is stored.
   * Asking again replaces the earlier link.
   */
  async createLink(portraitId, ttlSeconds) {
    const token = randomBytes(32).toString('base64url');
    const expires = Date.now() / 1000 + ttlSeconds;
    const response = await this.#call('link', `${this.#rest}/portraits?${new URLSearchParams({ id: `eq.${portraitId}`, select: 'id' })}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify({ download_token_hash: hashOf(token), download_expires_at: new Date(expires * 1000).toISOString() }),
    });
    if ((await response.json()).length !== 1) throw new ArchiveFailed('link_no_portrait');
    return [token, expires];
  }

  async #find(token) {
    if (!TOKEN.test(token)) return null;
    const now = new Date().toISOString();
    const response = await this.#call(
      'lookup',
      `${this.#rest}/portraits?${new URLSearchParams({
        download_token_hash: `eq.${hashOf(token)}`,
        download_expires_at: `gt.${now}`,
        select: 'storage_path,content_type,download_expires_at',
        limit: '1',
      })}`,
    );
    const [row] = await response.json();
    // Checked again here, so the rule does not rest on the database filter alone
    if (!row || !(Date.parse(row.download_expires_at) > Date.now())) return null;
    return row;
  }

  // The two methods below are what the QR download pages use (see download.js)

  /** { expires, placeholder } while the link works, otherwise null. */
  async info(token) {
    const row = await this.#find(token);
    return row ? { expires: Date.parse(row.download_expires_at) / 1000, placeholder: false } : null;
  }

  /** The portrait's bytes while the link works, otherwise null. */
  async image(token) {
    const row = await this.#find(token);
    if (!row) return null;
    const response = await this.#call('read', `${this.#storage}/${BUCKET}/${row.storage_path}`);
    return Buffer.from(await response.arrayBuffer());
  }
}

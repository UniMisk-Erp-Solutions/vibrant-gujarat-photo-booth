// The usage log and spending limits, kept in Supabase (hosted PostgreSQL).
//
// Same job and same rules as ledger.js, so the booth can use either. The secret
// key lives only in backend/.env and is sent only to Supabase over HTTPS; it never
// reaches the React app. A row holds no photograph, no URL and no key.
//
// The limit checks run inside one database function (reserve_attempt) that takes a
// lock, so two requests at the same moment cannot both pass the last free slot.
import { LedgerUnavailable, LimitReached, OPEN } from './ledger.js';
import { logger } from './logs.js';

const log = logger('photobooth');
const TIMEOUT_MS = 10_000;

export class SupabaseLedger {
  #base;
  #headers;
  #fetch;

  constructor(url, serviceKey, fetchImpl = globalThis.fetch) {
    this.#base = `${url.replace(/\/+$/, '')}/rest/v1`;
    this.#headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };
    this.#fetch = fetchImpl;
  }

  /** One retry for a dropped connection. Only the status is ever reported. */
  async #send(method, path, { params, json } = {}) {
    const query = params ? `?${new URLSearchParams(params)}` : '';
    for (const attempt of [1, 2]) {
      let response;
      try {
        response = await this.#fetch(`${this.#base}${path}${query}`, {
          method,
          headers: this.#headers,
          body: json === undefined ? undefined : JSON.stringify(json),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch (error) {
        if (attempt === 2) throw new LedgerUnavailable(error?.name ?? 'Error');
        continue;
      }
      if (response.status >= 500 && attempt === 1) continue;
      if (response.status >= 400) throw new LedgerUnavailable(`http_${response.status}`);
      return response.status === 204 ? null : response.json();
    }
    throw new LedgerUnavailable('unreachable');
  }

  /** A paid task already submitted for this photo in the last hour. */
  async resumableTask(fingerprint) {
    const rows = await this.#send('GET', '/attempts', {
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

  /** Checks every limit and records the attempt, as one transaction. */
  async reserve({ requestId, fingerprint, templateId, provider, billable, settings, sessionId = '' }) {
    const result = await this.#send('POST', '/rpc/reserve_attempt', {
      json: {
        p_request_id: requestId,
        p_fingerprint: fingerprint,
        p_template_id: templateId,
        p_provider: provider,
        p_billable: billable ? 1 : 0,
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

  async update(attemptId, status, { taskId = null, error = null, billable = null } = {}) {
    const body = { status, error, finished: OPEN.includes(status) ? null : Date.now() / 1000 };
    if (taskId !== null) body.task_id = taskId;
    if (billable !== null) body.billable = billable ? 1 : 0;
    try {
      await this.#send('PATCH', '/attempts', { params: { id: `eq.${attemptId}` }, json: body });
    } catch (failure) {
      // The visitor's portrait must still be delivered. The row stays as it was,
      // which only makes the limits stricter, never looser.
      if (!(failure instanceof LedgerUnavailable)) throw failure;
      log.warning(`usage log not updated: ${failure.message}`);
    }
  }

  async taskId(attemptId) {
    try {
      const rows = await this.#send('GET', '/attempts', { params: { id: `eq.${attemptId}`, select: 'task_id' } });
      return rows[0]?.task_id ?? null;
    } catch (failure) {
      if (failure instanceof LedgerUnavailable) return null;
      throw failure;
    }
  }

  async rows() {
    return this.#send('GET', '/attempts', { params: { order: 'id.asc' } });
  }

  close() {}
}

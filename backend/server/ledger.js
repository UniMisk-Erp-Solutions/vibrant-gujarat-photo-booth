// Usage log and spending limits, kept in SQLite so a restart cannot reset them.
//
// A row holds no photograph, no URL and no key: only times, IDs, the template,
// the outcome and a one-way fingerprint of the photo, used to spot duplicates.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const DAY = 24 * 60 * 60;
// Statuses of an attempt that may still be running at the provider
export const OPEN = ['reserved', 'submitted', 'uncertain'];

export class LedgerUnavailable extends Error {}

export class LimitReached extends Error {
  constructor(limit) {
    super(limit);
    this.limit = limit;
  }
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS attempts (
    id INTEGER PRIMARY KEY,
    request_id TEXT NOT NULL,
    fingerprint TEXT NOT NULL,
    template_id TEXT NOT NULL,
    provider TEXT NOT NULL,
    billable INTEGER NOT NULL,
    status TEXT NOT NULL,
    task_id TEXT,
    error TEXT,
    created REAL NOT NULL,
    finished REAL,
    session_id TEXT
)`;

const now = () => Date.now() / 1000;

export class Ledger {
  #db;

  constructor(path) {
    mkdirSync(dirname(path), { recursive: true });
    this.path = path;
    this.#db = new DatabaseSync(path, { timeout: 10_000 });
    this.#db.exec(SCHEMA);
    // A usage log made before visits were recorded
    const columns = this.#db.prepare('PRAGMA table_info(attempts)').all().map((row) => row.name);
    if (!columns.includes('session_id')) this.#db.exec('ALTER TABLE attempts ADD COLUMN session_id TEXT');
  }

  /** A paid task already submitted for this photo in the last hour. */
  async resumableTask(fingerprint) {
    return (
      this.#db
        .prepare(
          "SELECT * FROM attempts WHERE fingerprint = ? AND task_id IS NOT NULL AND status IN ('submitted', 'succeeded')" +
            ' AND created > ? ORDER BY id DESC LIMIT 1',
        )
        .get(fingerprint, now() - 3600) ?? null
    );
  }

  /** Checks every limit and records the attempt, as one transaction. */
  async reserve({ requestId, fingerprint, templateId, provider, billable, settings, sessionId = '' }) {
    const time = now();
    this.#db.exec('BEGIN IMMEDIATE');
    try {
      if (billable) this.#checkLimits(fingerprint, sessionId, time, settings);
      const { lastInsertRowid } = this.#db
        .prepare(
          'INSERT INTO attempts (request_id, fingerprint, template_id, provider, billable, status, created, session_id)' +
            " VALUES (?, ?, ?, ?, ?, 'reserved', ?, ?)",
        )
        .run(requestId, fingerprint, templateId, provider, billable ? 1 : 0, time, sessionId);
      this.#db.exec('COMMIT');
      return Number(lastInsertRowid);
    } catch (error) {
      this.#db.exec('ROLLBACK');
      throw error;
    }
  }

  #checkLimits(fingerprint, sessionId, time, settings) {
    const count = (where, ...args) =>
      this.#db.prepare(`SELECT COUNT(*) AS n FROM attempts WHERE billable = 1 AND ${where}`).get(...args).n;

    // One paid generation per visit. An attempt that cannot have been charged
    // is recorded as not billable, so it does not count.
    if (sessionId && count('session_id = ?', sessionId)) throw new LimitReached('visit');
    const uncertain = count("fingerprint = ? AND status = 'uncertain' AND created > ?", fingerprint, time - DAY);
    const tried = count('fingerprint = ? AND created > ?', fingerprint, time - DAY);
    if (uncertain || tried >= settings.maxAttemptsPerPhoto) throw new LimitReached('photo');
    if (count('created > ?', time - DAY) >= settings.dailyGenerationLimit) throw new LimitReached('daily');
    if (count('created > ?', time - 60) >= settings.perMinuteLimit) throw new LimitReached('minute');
    const running = count("status IN ('reserved', 'submitted') AND created > ?", time - settings.jobTimeoutSeconds);
    if (running >= settings.maxConcurrentGenerations) throw new LimitReached('concurrent');
  }

  async update(attemptId, status, { taskId = null, error = null, billable = null } = {}) {
    this.#db
      .prepare(
        'UPDATE attempts SET status = ?, task_id = COALESCE(?, task_id), error = ?,' +
          ' billable = COALESCE(?, billable), finished = ? WHERE id = ?',
      )
      .run(status, taskId, error, billable === null ? null : billable ? 1 : 0, OPEN.includes(status) ? null : now(), attemptId);
  }

  async taskId(attemptId) {
    return this.#db.prepare('SELECT task_id FROM attempts WHERE id = ?').get(attemptId)?.task_id ?? null;
  }

  async rows() {
    return this.#db.prepare('SELECT * FROM attempts ORDER BY id').all().map((row) => ({ ...row }));
  }

  close() {
    this.#db.close();
  }
}

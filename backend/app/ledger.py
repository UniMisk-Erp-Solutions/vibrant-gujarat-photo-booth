"""Usage log and spending limits, kept in SQLite so a restart cannot reset them.

A row holds no photograph, no URL and no key: only times, IDs, the template,
the outcome and a one-way fingerprint of the photo, used to spot duplicates.
"""

import sqlite3
import time
from contextlib import closing
from pathlib import Path

DAY = 24 * 60 * 60

SCHEMA = """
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
    finished REAL
)
"""

# Statuses of an attempt that may still be running at the provider
OPEN = ("reserved", "submitted", "uncertain")


class LimitReached(Exception):
    def __init__(self, limit: str):
        super().__init__(limit)
        self.limit = limit


class Ledger:
    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.path = path
        with closing(self._connect()) as db, db:
            db.execute(SCHEMA)

    def _connect(self) -> sqlite3.Connection:
        db = sqlite3.connect(self.path, timeout=10, isolation_level=None)
        db.row_factory = sqlite3.Row
        return db

    def resumable_task(self, fingerprint: str) -> sqlite3.Row | None:
        """A paid task already submitted for this photo in the last hour."""
        with closing(self._connect()) as db:
            return db.execute(
                "SELECT * FROM attempts WHERE fingerprint = ? AND task_id IS NOT NULL"
                " AND status IN ('submitted', 'succeeded') AND created > ?"
                " ORDER BY id DESC LIMIT 1",
                (fingerprint, time.time() - 3600),
            ).fetchone()

    def reserve(
        self,
        *,
        request_id: str,
        fingerprint: str,
        template_id: str,
        provider: str,
        billable: bool,
        settings,
    ) -> int:
        """Checks every limit and records the attempt, as one transaction."""
        now = time.time()
        with closing(self._connect()) as db:
            db.execute("BEGIN IMMEDIATE")
            try:
                if billable:
                    self._check_limits(db, fingerprint, now, settings)
                attempt_id = db.execute(
                    "INSERT INTO attempts (request_id, fingerprint, template_id,"
                    " provider, billable, status, created)"
                    " VALUES (?, ?, ?, ?, ?, 'reserved', ?)",
                    (request_id, fingerprint, template_id, provider, int(billable), now),
                ).lastrowid
                db.execute("COMMIT")
            except BaseException:
                db.execute("ROLLBACK")
                raise
        return attempt_id

    def _check_limits(self, db, fingerprint: str, now: float, settings) -> None:
        def count(where: str, *args) -> int:
            return db.execute(
                f"SELECT COUNT(*) FROM attempts WHERE billable = 1 AND {where}", args
            ).fetchone()[0]

        uncertain = count("fingerprint = ? AND status = 'uncertain' AND created > ?", fingerprint, now - DAY)
        tried = count("fingerprint = ? AND created > ?", fingerprint, now - DAY)
        if uncertain or tried >= settings.max_attempts_per_photo:
            raise LimitReached("photo")
        if count("created > ?", now - DAY) >= settings.daily_generation_limit:
            raise LimitReached("daily")
        if count("created > ?", now - 60) >= settings.per_minute_limit:
            raise LimitReached("minute")
        running = count(
            "status IN ('reserved', 'submitted') AND created > ?",
            now - settings.job_timeout_seconds,
        )
        if running >= settings.max_concurrent_generations:
            raise LimitReached("concurrent")

    def update(self, attempt_id: int, status: str, *, task_id=None, error=None, billable=None) -> None:
        with closing(self._connect()) as db:
            db.execute(
                "UPDATE attempts SET status = ?, task_id = COALESCE(?, task_id),"
                " error = ?, billable = COALESCE(?, billable), finished = ?"
                " WHERE id = ?",
                (
                    status,
                    task_id,
                    error,
                    None if billable is None else int(billable),
                    None if status in OPEN else time.time(),
                    attempt_id,
                ),
            )

    def rows(self) -> list[dict]:
        with closing(self._connect()) as db:
            return [dict(row) for row in db.execute("SELECT * FROM attempts ORDER BY id")]

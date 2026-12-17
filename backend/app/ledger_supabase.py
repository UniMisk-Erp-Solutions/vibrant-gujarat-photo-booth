"""The usage log and spending limits, kept in Supabase (hosted PostgreSQL).

Same job and same rules as ledger.py, so the booth can use either. The secret
key lives only in backend/.env and is sent only to Supabase over HTTPS; it never
reaches the React app. A row holds no photograph, no URL and no key.

The limit checks run inside one database function (reserve_attempt) that takes a
lock, so two requests at the same moment cannot both pass the last free slot.
"""

import logging
import time

import httpx

from .ledger import OPEN, LedgerUnavailable, LimitReached

log = logging.getLogger("photobooth")

TIMEOUT = httpx.Timeout(10, connect=5)


class SupabaseLedger:
    def __init__(self, url: str, service_key: str, transport: httpx.BaseTransport | None = None):
        key = service_key
        self._http = httpx.Client(
            base_url=url.rstrip("/") + "/rest/v1",
            headers={"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"},
            timeout=TIMEOUT,
            transport=transport,
        )

    def _send(self, method: str, path: str, **kwargs) -> httpx.Response:
        """One retry for a dropped connection. Only the status is ever reported."""
        for attempt in (1, 2):
            try:
                response = self._http.request(method, path, **kwargs)
            except httpx.HTTPError as error:
                if attempt == 2:
                    raise LedgerUnavailable(type(error).__name__) from None
                continue
            if response.status_code >= 500 and attempt == 1:
                continue
            if response.status_code >= 400:
                raise LedgerUnavailable(f"http_{response.status_code}")
            return response
        raise LedgerUnavailable("unreachable")  # pragma: no cover

    def resumable_task(self, fingerprint: str) -> dict | None:
        """A paid task already submitted for this photo in the last hour."""
        rows = self._send(
            "GET",
            "/attempts",
            params={
                "fingerprint": f"eq.{fingerprint}",
                "task_id": "not.is.null",
                "status": "in.(submitted,succeeded)",
                "created": f"gt.{time.time() - 3600}",
                "order": "id.desc",
                "limit": "1",
            },
        ).json()
        return rows[0] if rows else None

    def reserve(
        self,
        *,
        request_id: str,
        fingerprint: str,
        template_id: str,
        provider: str,
        billable: bool,
        settings,
        session_id: str = "",
    ) -> int:
        """Checks every limit and records the attempt, as one transaction."""
        result = self._send(
            "POST",
            "/rpc/reserve_attempt",
            json={
                "p_request_id": request_id,
                "p_fingerprint": fingerprint,
                "p_template_id": template_id,
                "p_provider": provider,
                "p_billable": int(billable),
                "p_session_id": session_id,
                "p_max_attempts_per_photo": settings.max_attempts_per_photo,
                "p_daily": settings.daily_generation_limit,
                "p_per_minute": settings.per_minute_limit,
                "p_max_concurrent": settings.max_concurrent_generations,
                "p_job_timeout": settings.job_timeout_seconds,
            },
        ).json()
        if "limit" in result:
            raise LimitReached(result["limit"])
        return int(result["id"])

    def update(self, attempt_id: int, status: str, *, task_id=None, error=None, billable=None) -> None:
        body = {"status": status, "error": error, "finished": None if status in OPEN else time.time()}
        if task_id is not None:
            body["task_id"] = task_id
        if billable is not None:
            body["billable"] = int(billable)
        try:
            self._send("PATCH", "/attempts", params={"id": f"eq.{attempt_id}"}, json=body)
        except LedgerUnavailable as error_:
            # The visitor's portrait must still be delivered. The row stays as it
            # was, which only makes the limits stricter, never looser.
            log.warning("usage log not updated: %s", error_)

    def task_id(self, attempt_id: int) -> str | None:
        try:
            rows = self._send("GET", "/attempts", params={"id": f"eq.{attempt_id}", "select": "task_id"}).json()
        except LedgerUnavailable:
            return None
        return rows[0]["task_id"] if rows else None

    def rows(self) -> list[dict]:
        return self._send("GET", "/attempts", params={"order": "id.asc"}).json()

    def close(self) -> None:
        self._http.close()

"""Runs generations and holds them in memory until the kiosk collects them.

Run one server process: a job exists only in the process that created it.
"""

import asyncio
import hashlib
import logging
import secrets
import time
from dataclasses import dataclass, field

from . import images, wavespeed
from .ledger import Ledger, LimitReached
from .prompts import build_prompt

log = logging.getLogger("photobooth")


class RequestConflict(Exception):
    """A request ID was reused for a different photo or template."""


@dataclass
class Job:
    id: str
    fingerprint: str
    template_id: str
    placeholder: bool
    session_id: str = ""
    people: int | None = None
    experience: str = "single"
    share_token: str | None = None
    share_expires: float = 0
    status: str = "processing"  # processing | succeeded | failed
    error: str | None = None  # failed | timeout
    image: bytes | None = None
    media_type: str | None = None
    created: float = field(default_factory=time.monotonic)
    task: asyncio.Task | None = None


class JobManager:
    def __init__(self, settings, ledger: Ledger, client: wavespeed.WaveSpeedClient | None, prompts: dict):
        self.settings = settings
        self.prompts = prompts
        self.ledger = ledger
        self.client = client
        self.jobs: dict[str, Job] = {}
        self.requests: dict[str, str] = {}  # request ID -> job ID
        self.lock = asyncio.Lock()

    @property
    def paid(self) -> bool:
        return self.settings.ai_provider == "wavespeed"

    async def create(
        self, request_id: str, template_id: str, photo: bytes, session_id: str, people: int, experience: str
    ) -> Job:
        """Returns the existing job for a repeated request, so it costs nothing."""
        key = f"{template_id}/{experience}/{people}"
        fingerprint = hashlib.sha256(key.encode() + b"\0" + photo).hexdigest()
        async with self.lock:
            self.prune()
            known = self.jobs.get(self.requests.get(request_id, ""))
            if known and known.fingerprint != fingerprint:
                raise RequestConflict
            same = next(
                (j for j in reversed(self.jobs.values()) if j.fingerprint == fingerprint and j.status != "failed"),
                None,
            )
            if same:
                self.requests[request_id] = same.id
                return same
            # One paid portrait per visit: a second photo or template in the same
            # visit gets the portrait already made or being made
            if self.paid and session_id:
                earlier_job = next(
                    (j for j in self.jobs.values() if j.session_id == session_id and j.status != "failed"),
                    None,
                )
                if earlier_job:
                    self.requests[request_id] = earlier_job.id
                    return earlier_job

            job = Job(secrets.token_urlsafe(24), fingerprint, template_id, placeholder=not self.paid, session_id=session_id, people=people, experience=experience)
            # A paid task from before a restart or an expired result is collected
            # again rather than bought again
            earlier = self.ledger.resumable_task(fingerprint) if self.paid else None
            if earlier:
                attempt_id, task_id = earlier["id"], earlier["task_id"]
            else:
                task_id = None
                attempt_id = self.ledger.reserve(
                    request_id=request_id,
                    fingerprint=fingerprint,
                    template_id=template_id,
                    provider=self.settings.ai_provider,
                    billable=self.paid,
                    settings=self.settings,
                    session_id=session_id,
                )
            self.jobs[job.id] = job
            self.requests[request_id] = job.id
            job.task = asyncio.create_task(self._run(job, attempt_id, task_id, photo))
        return job

    async def _run(self, job: Job, attempt_id: int, task_id: str | None, photo: bytes) -> None:
        try:
            async with asyncio.timeout(self.settings.job_timeout_seconds):
                if self.paid:
                    data = await self._generate(job, attempt_id, task_id, photo)
                else:
                    await asyncio.sleep(self.settings.mock_delay_seconds)
                    data = images.mock_result(photo)
            job.image, job.media_type = images.check_result(data)
            job.status = "succeeded"
            self.ledger.update(attempt_id, "succeeded")
        except TimeoutError:
            # A submitted task keeps its ID, so trying again collects it for free.
            # Without an ID the submit may or may not have been charged.
            status = "failed"
            if self.paid:
                status = "submitted" if self.ledger.task_id(attempt_id) else "uncertain"
            self._fail(job, attempt_id, "timeout", status, "timeout")
        except wavespeed.NotSent as error:
            self._fail(job, attempt_id, "failed", "failed", error.code, billable=False)
        except wavespeed.Uncertain as error:
            self._fail(job, attempt_id, "failed", "uncertain", error.code)
        except wavespeed.Rejected as error:
            # A request WaveSpeed refused outright (4xx) is not charged
            refused = error.code.startswith("http_4")
            self._fail(job, attempt_id, "failed", "failed", error.code, billable=False if refused else None)
        except wavespeed.ProviderError as error:
            self._fail(job, attempt_id, "failed", "submitted", error.code)
        except images.WrongOutput as error:
            # Already paid for, and buying it again would give the same: block it
            self._fail(job, attempt_id, "failed", "uncertain" if self.paid else "failed", str(error))
        except Exception as error:  # only the type is logged: texts may hold URLs
            self._fail(job, attempt_id, "failed", "uncertain" if self.paid else "failed", type(error).__name__)
        finally:
            log.info("job=%s template=%s status=%s", job.id[:8], job.template_id, job.status)

    async def _generate(self, job: Job, attempt_id: int, task_id: str | None, photo: bytes) -> bytes:
        if task_id is None:
            task_id = await self.client.submit(build_prompt(self.prompts, job.template_id, job.experience, job.people), photo)
            self.ledger.update(attempt_id, "submitted", task_id=task_id)

        failures = 0
        while True:
            await asyncio.sleep(self.settings.poll_interval_seconds)
            try:
                url = await self.client.poll(task_id)
                if url:
                    return await self.client.download(url)
                failures = 0
            except wavespeed.Rejected:
                raise
            except wavespeed.ProviderError:
                failures += 1
                if failures >= 5:
                    raise

    def _fail(self, job, attempt_id, error, ledger_status, reason, billable=None) -> None:
        job.status, job.error = "failed", error
        self.ledger.update(attempt_id, ledger_status, error=reason, billable=billable)
        log.warning("job=%s failed reason=%s", job.id[:8], reason)

    def get(self, job_id: str) -> Job | None:
        self.prune()
        return self.jobs.get(job_id)

    def discard(self, job_id: str) -> None:
        """Forgets the visitor's image. A running paid task is left to finish."""
        job = self.jobs.get(job_id)
        if job is None:
            return
        if job.status == "processing" and not self.paid:
            job.task.cancel()
        if job.status != "processing" or not self.paid:
            self._drop(job_id)

    def prune(self) -> None:
        limit = time.monotonic() - self.settings.result_ttl_seconds
        for job in list(self.jobs.values()):
            if job.created < limit and job.status != "processing":
                self._drop(job.id)

    def _drop(self, job_id: str) -> None:
        self.jobs.pop(job_id, None)
        for request_id in [r for r, j in self.requests.items() if j == job_id]:
            del self.requests[request_id]

    async def close(self) -> None:
        tasks = [job.task for job in self.jobs.values() if job.task]
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        if self.client:
            await self.client.close()


__all__ = ["Job", "JobManager", "LimitReached", "RequestConflict"]

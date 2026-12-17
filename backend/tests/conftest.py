"""Shared helpers. No test may reach the network or read backend/.env."""

import io
import json
import sys
import time
import uuid
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.auth import cookie_value  # noqa: E402
from app.config import Settings  # noqa: E402
from app.main import create_app  # noqa: E402
from app.wavespeed import WaveSpeedClient  # noqa: E402

FAKE_KEY = "test-key-SECRET-0123456789"
PAIRING_CODE = "test-pairing-code-SECRET-0123456789-abcdef"
OUTPUT_URL = "https://files.example.test/private/result-SECRET.png"


def make_photo(color="#336699", size=(600, 800), fmt="PNG", **save) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, color).save(buffer, fmt, **save)
    return buffer.getvalue()


class FakeWaveSpeed:
    """Answers like the documented API and records every call."""

    def __init__(self):
        self.submits: list[dict] = []
        self.polls = 0
        self.downloads: list[httpx.Request] = []
        self.statuses = ["processing", "completed"]
        self.submit_response: httpx.Response | Exception | None = None
        self.output = make_photo("#ff0000", (836, 1254), "PNG")

    def __call__(self, request: httpx.Request) -> httpx.Response:
        if request.method == "POST":
            self.submits.append({"headers": request.headers, "body": json.loads(request.content), "url": str(request.url)})
            if isinstance(self.submit_response, Exception):
                raise self.submit_response
            return self.submit_response or httpx.Response(200, json={"data": {"id": f"task-{len(self.submits)}"}})
        if request.url.host == "files.example.test":
            self.downloads.append(request)
            return httpx.Response(200, content=self.output)
        status = self.statuses[min(self.polls, len(self.statuses) - 1)]
        self.polls += 1
        outputs = [OUTPUT_URL, OUTPUT_URL + "2"] if status == "completed" else []
        return httpx.Response(200, json={"data": {"status": status, "outputs": outputs}})


@pytest.fixture(autouse=True)
def no_real_network(monkeypatch):
    async def refuse(self, request):
        raise AssertionError(f"a test tried to use the network: {request.url.host}")

    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", refuse)


@pytest.fixture
def fake():
    return FakeWaveSpeed()


@pytest.fixture
def make_client(tmp_path, fake):
    """make_client(paid=True, **settings) returns a running TestClient."""
    opened = []

    def build(paid=True, paired=True, **overrides):
        values = dict(
            ai_provider="wavespeed" if paid else "mock",
            paid_generation_enabled=paid,
            wavespeed_api_key=FAKE_KEY if paid else "",
            kiosk_token=PAIRING_CODE if paid else "",
            database_path=tmp_path / "usage.db",
            share_path=tmp_path / "shares",
            poll_interval_seconds=0.01,
            mock_delay_seconds=0.01,
            allowed_hosts="testserver",
            daily_generation_limit=20,
            per_minute_limit=20,
            # The test photographs are coloured shapes with no face; the face check has its own tests
            require_face=False,
        )
        values.update(overrides)
        settings = Settings(_env_file=None, **values)
        provider = WaveSpeedClient(settings.wavespeed_api_key, httpx.MockTransport(fake)) if settings.paid_ready else None
        client = TestClient(create_app(settings, provider), base_url="https://testserver")
        client.__enter__()
        code = settings.kiosk_token.get_secret_value()
        if paired and code:
            client.cookies.set("kiosk", cookie_value(code), domain="testserver.local", path="/api")
        opened.append(client)
        return client

    yield build
    for client in opened:
        client.__exit__(None, None, None)


def start(client, photo=None, template="asiaticLion", request_id="request-0000000001", session=None, **headers):
    """Each call is a new visit unless `session` is given."""
    return client.post(
        "/api/generations",
        content=photo if photo is not None else make_photo(),
        headers={"Content-Type": "image/png", "X-Template-Id": template, "X-Request-Id": request_id, "X-Session-Id": session or str(uuid.uuid4()), "X-Experience": "single", **headers},
    )


def finish(client, job_id, timeout=5):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        job = client.get(f"/api/generations/{job_id}").json()
        if job["status"] != "processing":
            return job
        time.sleep(0.01)
    raise AssertionError("job did not finish")

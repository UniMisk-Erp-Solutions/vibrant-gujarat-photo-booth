"""The Supabase usage log, tested against a supa. No test reaches the network."""

import json
from types import SimpleNamespace

import httpx
import pytest

from app import main
from app.ledger import LedgerUnavailable, LimitReached
from app.ledger_supabase import SupabaseLedger

from conftest import make_photo, start

URL = "https://project.example.test"
KEY = "supabase-service-key-SECRET-0123456789"
LIMITS = SimpleNamespace(
    max_attempts_per_photo=2, daily_generation_limit=20, per_minute_limit=4, max_concurrent_generations=2, job_timeout_seconds=150
)


class FakeSupabase:
    def __init__(self):
        self.requests: list[httpx.Request] = []
        self.reserve_result = {"id": 7}
        self.rows: list = []
        self.status = 200

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if self.status != 200:
            return httpx.Response(self.status, json={"message": "SECRET detail"})
        if request.url.path.endswith("/rpc/reserve_attempt"):
            return httpx.Response(200, json=self.reserve_result)
        if request.method == "PATCH":
            return httpx.Response(204)
        return httpx.Response(200, json=self.rows)


@pytest.fixture
def supa():
    return FakeSupabase()


@pytest.fixture
def ledger(supa):
    return SupabaseLedger(URL, KEY, httpx.MockTransport(supa))


def reserve(ledger, **kw):
    return ledger.reserve(
        request_id="r1", fingerprint="f" * 64, template_id="asiaticLion", provider="wavespeed",
        billable=True, settings=LIMITS, session_id="visit-1", **kw
    )


def test_a_reservation_returns_the_new_row_and_sends_the_limits(ledger, supa):
    assert reserve(ledger) == 7
    sent = json.loads(supa.requests[0].content)
    assert sent["p_daily"] == 20 and sent["p_billable"] == 1 and sent["p_session_id"] == "visit-1"
    assert supa.requests[0].headers["apikey"] == KEY


@pytest.mark.parametrize("limit", ["visit", "photo", "daily", "minute", "concurrent"])
def test_a_refused_reservation_names_the_limit(ledger, supa, limit):
    supa.reserve_result = {"limit": limit}
    with pytest.raises(LimitReached) as caught:
        reserve(ledger)
    assert caught.value.limit == limit


def test_an_update_sends_only_what_it_was_given(ledger, supa):
    ledger.update(7, "submitted", task_id="task-1")
    body = json.loads(supa.requests[0].content)
    assert body["task_id"] == "task-1" and body["finished"] is None and "billable" not in body
    ledger.update(7, "failed", error="http_400", billable=False)
    body = json.loads(supa.requests[1].content)
    assert body["billable"] == 0 and body["error"] == "http_400" and body["finished"] is not None and "task_id" not in body


def test_a_resumable_task_is_found_or_not(ledger, supa):
    assert ledger.resumable_task("f" * 64) is None
    supa.rows = [{"id": 3, "task_id": "task-9"}]
    assert ledger.resumable_task("f" * 64)["task_id"] == "task-9"
    assert supa.requests[-1].url.params["status"] == "in.(submitted,succeeded)"


def test_an_unreachable_log_stops_a_reservation_without_leaking_detail(ledger, supa):
    supa.status = 503
    with pytest.raises(LedgerUnavailable) as caught:
        reserve(ledger)
    assert "SECRET" not in str(caught.value) and KEY not in str(caught.value)


def test_a_failed_update_does_not_stop_the_portrait(ledger, supa):
    supa.status = 500
    ledger.update(7, "succeeded")  # must not raise


def test_the_booth_answers_unavailable_when_the_log_is_down(make_client, fake, monkeypatch):
    down = FakeSupabase()
    down.status = 503
    monkeypatch.setattr(main, "SupabaseLedger", lambda url, key: SupabaseLedger(url, key, httpx.MockTransport(down)))
    client = make_client(paid=True, supabase_url=URL, supabase_service_key=KEY)
    response = start(client, make_photo())
    assert response.status_code == 503 and response.json()["detail"]["code"] == "unavailable"
    assert fake.submits == []  # nothing paid was started


def test_the_booth_uses_supabase_when_it_is_configured(make_client, fake, monkeypatch):
    log = FakeSupabase()
    monkeypatch.setattr(main, "SupabaseLedger", lambda url, key: SupabaseLedger(url, key, httpx.MockTransport(log)))
    client = make_client(paid=True, supabase_url=URL, supabase_service_key=KEY)
    assert start(client, make_photo()).status_code == 202
    assert any(r.url.path.endswith("/rpc/reserve_attempt") for r in log.requests)

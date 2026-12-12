import base64
import io
import logging
import re
import sqlite3
from pathlib import Path

import httpx
import pytest
from conftest import FAKE_KEY, OUTPUT_URL, PAIRING_CODE, finish, make_photo, start
from PIL import Image

from app import wavespeed
from app.config import Settings
from app.prompts import SCENES, build_prompt

ROOT = Path(__file__).resolve().parent.parent.parent


def test_every_frontend_template_has_a_prompt():
    source = (ROOT / "src" / "data" / "templates.js").read_text(encoding="utf-8")
    ids = re.findall(r"\{ id: '(\w+)'", source)
    assert len(ids) == 10
    assert set(ids) == set(SCENES)


def test_paid_generation_is_off_by_default(monkeypatch):
    for name in ("AI_PROVIDER", "PAID_GENERATION_ENABLED", "WAVESPEED_API_KEY"):
        monkeypatch.delenv(name, raising=False)
    settings = Settings(_env_file=None)
    assert settings.ai_provider == "mock"
    assert not settings.paid_ready


def test_provider_without_the_switch_refuses(make_client, fake):
    client = make_client(paid=True, paid_generation_enabled=False)
    response = start(client)
    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "unavailable"
    assert fake.submits == []


def test_successful_generation(make_client, fake):
    client = make_client()
    created = start(client)
    assert created.status_code == 202
    job = finish(client, created.json()["id"])
    assert job["status"] == "succeeded" and job["placeholder"] is False

    image = client.get(f"/api/generations/{job['id']}/image")
    assert image.headers["content-type"] == "image/png"
    assert image.headers["cache-control"] == "no-store"
    assert Image.open(io.BytesIO(image.content)).size == (836, 1254)
    assert image.content == fake.output  # delivered as received, never resized

    assert len(fake.submits) == 1
    sent = fake.submits[0]
    assert sent["url"].endswith("/bytedance/seedream-v5.5/edit")
    assert sent["headers"]["authorization"] == f"Bearer {FAKE_KEY}"
    body = sent["body"]
    assert body["resolution"] == "1k" and body["aspect_ratio"] == "2:3"
    assert body["output_format"] == "png"
    assert set(body) == {"prompt", "images", "resolution", "aspect_ratio", "output_format"}
    assert body["prompt"] == build_prompt("kingOfGir")
    assert len(body["images"]) == 1
    # One output is used, and the output host never sees the key
    assert len(fake.downloads) == 1
    assert "authorization" not in fake.downloads[0].headers


def test_photo_is_resized_and_stripped_of_metadata(make_client, fake):
    exif = Image.Exif()
    exif[0x010F] = "SecretCameraMaker"
    photo = make_photo(size=(3000, 2000), fmt="JPEG", exif=exif.tobytes())
    client = make_client()
    created = start(client, photo, **{"Content-Type": "image/jpeg"})
    finish(client, created.json()["id"])
    data = base64.b64decode(fake.submits[0]["body"]["images"][0].split(",", 1)[1])
    sent = Image.open(io.BytesIO(data))
    assert max(sent.size) == 2048
    assert not sent.getexif()
    assert b"SecretCameraMaker" not in data


def test_repeated_request_is_charged_once(make_client, fake):
    client = make_client()
    photo = make_photo()
    first = start(client, photo).json()
    again = start(client, photo).json()
    other_id = start(client, photo, request_id="request-0000000002").json()
    assert first["id"] == again["id"] == other_id["id"]
    finish(client, first["id"])
    assert start(client, photo).json()["id"] == first["id"]
    assert len(fake.submits) == 1


def test_request_id_cannot_be_reused_for_another_photo(make_client, fake):
    client = make_client()
    finish(client, start(client).json()["id"])
    response = start(client, make_photo("#000000"))
    assert response.status_code == 409
    assert len(fake.submits) == 1


def test_discarded_result_is_collected_again_without_paying(make_client, fake):
    client = make_client()
    photo = make_photo()
    job = finish(client, start(client, photo).json()["id"])
    assert client.delete(f"/api/generations/{job['id']}").status_code == 204
    assert client.get(f"/api/generations/{job['id']}/image").status_code == 404
    again = finish(client, start(client, photo).json()["id"])
    assert again["status"] == "succeeded"
    assert len(fake.submits) == 1


def test_no_response_from_provider_is_never_resent(make_client, fake):
    fake.submit_response = httpx.ReadTimeout("lost")
    client = make_client()
    photo = make_photo()
    assert finish(client, start(client, photo).json()["id"])["status"] == "failed"
    response = start(client, photo)
    assert response.status_code == 429
    assert response.json()["detail"]["code"] == "limit"
    assert len(fake.submits) == 1


def test_attempts_per_photo_are_limited(make_client, fake):
    fake.statuses = ["failed"]
    client = make_client(max_attempts_per_photo=2)
    photo = make_photo()
    for _ in range(2):
        assert finish(client, start(client, photo).json()["id"])["status"] == "failed"
    assert start(client, photo).status_code == 429
    assert len(fake.submits) == 2


def test_daily_limit_survives_a_restart(make_client, fake):
    client = make_client(daily_generation_limit=1)
    finish(client, start(client).json()["id"])
    restarted = make_client(daily_generation_limit=1)
    response = start(restarted, make_photo("#111111"), request_id="request-0000000009")
    assert response.status_code == 429
    assert len(fake.submits) == 1


def test_per_minute_limit(make_client, fake):
    client = make_client(per_minute_limit=1)
    finish(client, start(client).json()["id"])
    response = start(client, make_photo("#222222"), request_id="request-0000000003")
    assert response.status_code == 429
    assert len(fake.submits) == 1


def test_concurrent_limit(make_client, fake):
    fake.statuses = ["processing"]
    client = make_client(max_concurrent_generations=1, job_timeout_seconds=30)
    assert start(client).status_code == 202
    response = start(client, make_photo("#333333"), request_id="request-0000000004")
    assert response.status_code == 429


def test_zero_daily_limit_blocks_all_spending(make_client, fake):
    client = make_client(daily_generation_limit=0)
    assert start(client).status_code == 429
    assert fake.submits == []


def test_job_timeout(make_client, fake):
    fake.statuses = ["processing"]
    client = make_client(job_timeout_seconds=0.2)
    job = finish(client, start(client).json()["id"])
    assert job["status"] == "failed" and job["error"] == "timeout"


def test_mock_mode_never_contacts_the_provider(make_client, fake):
    client = make_client(paid=False, daily_generation_limit=0)
    job = finish(client, start(client).json()["id"])
    assert job["status"] == "succeeded" and job["placeholder"] is True
    assert client.get(f"/api/generations/{job['id']}/image").status_code == 200
    assert fake.submits == []


def test_invalid_requests(make_client, fake):
    client = make_client(max_upload_bytes=1_000_000)
    assert start(client, template="nope").status_code == 422
    assert start(client, request_id="x").status_code == 422
    assert start(client, b"not an image").status_code == 422
    assert start(client, make_photo(size=(64, 64))).status_code == 422
    assert start(client, **{"Content-Type": "text/plain"}).status_code == 415
    assert start(client, b"0" * 1_000_001).status_code == 413
    # A form posted by another web page cannot carry the custom headers
    assert client.post("/api/generations", content=make_photo(), headers={"Content-Type": "image/png"}).status_code == 422
    assert client.get("/api/health", headers={"host": "evil.example"}).status_code == 400
    assert fake.submits == []


def test_health_and_errors_do_not_reveal_the_key(make_client):
    client = make_client()
    text = client.get("/api/health").text
    assert FAKE_KEY not in text
    assert client.get("/api/health").json()["paid_generation"] is True


def test_logs_and_usage_log_hold_no_secrets_photos_or_urls(make_client, fake, caplog, tmp_path):
    caplog.set_level(logging.DEBUG, logger="photobooth")
    caplog.set_level(logging.INFO)
    client = make_client()
    finish(client, start(client).json()["id"])
    fake.submit_response = httpx.Response(401, json={"message": f"bad key {FAKE_KEY}"})
    finish(client, start(client, make_photo("#444444"), request_id="request-0000000005").json()["id"])

    with sqlite3.connect(tmp_path / "usage.db") as db:
        rows = db.execute("SELECT * FROM attempts").fetchall()
    assert len(rows) == 2
    photo_sent = fake.submits[0]["body"]["images"][0][:60]
    # httpx's own request lines are silenced; the test client's are not the server's
    server_logs = "\n".join(r.getMessage() for r in caplog.records if not r.name.startswith("httpx"))
    assert "job=" in server_logs
    for text in (server_logs, str(rows)):
        for secret in (FAKE_KEY, OUTPUT_URL, "files.example.test", photo_sent, "base64"):
            assert secret not in text
    assert logging.getLogger("httpx").level == logging.WARNING


def test_access_log_hides_job_ids(make_client, caplog):
    make_client()
    caplog.set_level(logging.INFO, logger="uvicorn.access")
    logger = logging.getLogger("uvicorn.access")
    logger.addHandler(caplog.handler)
    try:
        logger.info('%s - "%s %s HTTP/%s" %d', "127.0.0.1:1", "GET", "/api/generations/SeCrEt_id-123/image", "1.1", 200)
    finally:
        logger.removeHandler(caplog.handler)
    assert "SeCrEt" not in caplog.text
    assert "/api/generations/:id/image" in caplog.text


def test_the_kiosk_cannot_ask_for_another_resolution(make_client, fake):
    client = make_client()
    extra = {"X-Resolution": "3k", "X-Output-Format": "jpeg", "X-Num-Images": "4"}
    created = client.post(
        "/api/generations?resolution=3k&output_format=jpeg",
        content=make_photo(),
        headers={"Content-Type": "image/png", "X-Template-Id": "kingOfGir", "X-Request-Id": "request-0000000010", **extra},
    )
    finish(client, created.json()["id"])
    body = fake.submits[0]["body"]
    assert (body["resolution"], body["output_format"], len(body["images"])) == ("1k", "png", 1)


def test_environment_cannot_raise_the_resolution(monkeypatch):
    monkeypatch.setenv("RESOLUTION", "3k")
    monkeypatch.setenv("OUTPUT_RESOLUTION", "3k")
    assert not hasattr(Settings(_env_file=None), "resolution")
    assert wavespeed.build_payload("p", b"x")["resolution"] == "1k"


@pytest.mark.parametrize(
    "change",
    [{"resolution": "1.5k"}, {"resolution": "2k"}, {"output_format": "jpeg"}, {"aspect_ratio": "1:1"}, {"num_images": 2}, {"images": ["a", "b"]}],
)
def test_a_changed_request_is_never_sent(make_client, fake, monkeypatch, change):
    original = wavespeed.build_payload
    monkeypatch.setattr(wavespeed, "build_payload", lambda prompt, photo: {**original(prompt, photo), **change})
    client = make_client()
    assert finish(client, start(client).json()["id"])["status"] == "failed"
    assert fake.submits == []


@pytest.mark.parametrize(
    "size, fmt",
    [((1024, 1536), "PNG"), ((1254, 1881), "PNG"), ((836, 1254), "JPEG"), ((1000, 1000), "PNG")],
)
def test_wrong_output_is_refused_and_not_bought_again(make_client, fake, size, fmt):
    fake.output = make_photo("#00ff00", size, fmt)
    client = make_client()
    photo = make_photo()
    job = finish(client, start(client, photo).json()["id"])
    assert job["status"] == "failed"
    assert client.get(f"/api/generations/{job['id']}/image").status_code == 409
    assert start(client, photo).status_code == 429
    assert len(fake.submits) == 1


@pytest.mark.parametrize(
    "size, expected",
    [((1920, 1080), (720, 1080)), ((3000, 4000), (836, 1254)), ((300, 400), (266, 399))],
)
def test_mock_result_is_a_2_3_png_never_enlarged(make_client, size, expected):
    client = make_client(paid=False)
    job = finish(client, start(client, make_photo(size=size)).json()["id"])
    image = client.get(f"/api/generations/{job['id']}/image")
    result = Image.open(io.BytesIO(image.content))
    assert result.format == "PNG" and result.size == expected


def test_health_reports_the_fixed_output(make_client):
    output = make_client(paid=False).get("/api/health").json()["output"]
    assert output == {"resolution": "1k", "aspect_ratio": "2:3", "format": "png", "count": 1}


def pair(client, code):
    return client.post("/api/pair", data={"code": code})


def test_unpaired_device_cannot_generate_or_read(make_client, fake):
    owner = make_client()
    job = finish(owner, start(owner).json()["id"])
    stranger = make_client(paired=False)
    assert start(stranger, make_photo("#555555")).status_code == 401
    assert start(stranger, make_photo("#555555")).json()["detail"]["code"] == "unavailable"
    for response in (
        stranger.get(f"/api/generations/{job['id']}"),
        owner.get(f"/api/generations/{job['id']}/image", headers={"Cookie": "kiosk=forged"}),
        stranger.delete(f"/api/generations/{job['id']}"),
    ):
        assert response.status_code == 401
    assert len(fake.submits) == 1


def test_pairing_with_the_code_allows_generation(make_client, fake):
    client = make_client(paired=False)
    assert "enter the pairing code" in client.get("/api/pair").text
    assert pair(client, "wrong").status_code == 401
    response = pair(client, PAIRING_CODE)
    assert response.status_code == 200
    cookie = response.headers["set-cookie"].lower()
    for flag in ("httponly", "secure", "samesite=strict", "path=/api"):
        assert flag in cookie
    assert PAIRING_CODE.lower() not in cookie and PAIRING_CODE not in response.text
    assert finish(client, start(client).json()["id"])["status"] == "succeeded"


def test_changing_the_code_unpairs_devices(make_client):
    old = make_client()
    cookie = old.cookies.get("kiosk")
    new = make_client(paired=False, kiosk_token="another-code-" + "x" * 30)
    new.cookies.set("kiosk", cookie, domain="testserver.local", path="/api")
    assert start(new).status_code == 401


def test_pairing_attempts_are_limited(make_client):
    client = make_client(paired=False)
    for _ in range(5):
        assert pair(client, "guess").status_code == 401
    assert pair(client, PAIRING_CODE).status_code == 429


@pytest.mark.parametrize("code", ["", "short-code"])
def test_no_paid_generation_without_a_long_pairing_code(make_client, fake, code):
    client = make_client(kiosk_token=code)
    assert client.get("/api/health").json()["paid_generation"] is False
    assert start(client).status_code == 401
    assert pair(client, code).status_code == 503
    assert fake.submits == []


def test_mock_mode_with_a_code_also_needs_pairing(make_client):
    client = make_client(paid=False, kiosk_token=PAIRING_CODE, paired=False)
    assert start(client).status_code == 401
    pair(client, PAIRING_CODE)
    assert start(client).status_code == 202


def test_pairing_code_is_never_logged(make_client, caplog):
    caplog.set_level(logging.INFO, logger="photobooth")
    client = make_client(paired=False)
    pair(client, PAIRING_CODE)
    pair(client, PAIRING_CODE + "typo")
    assert "paired" in caplog.text
    assert PAIRING_CODE not in caplog.text

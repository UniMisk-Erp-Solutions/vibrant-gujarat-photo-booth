"""Client for WaveSpeedAI, model bytedance/seedream-v5.5/edit.

Errors raised here carry a short code only. Response bodies, URLs and httpx
exception texts are never put in them, because they can reach the logs.
"""

import base64
from urllib.parse import urlsplit

import httpx

from . import output

API = "https://api.wavespeed.ai/api/v3"
MODEL = "bytedance/seedream-v5.5/edit"
MAX_RESULT_BYTES = 40 * 1024 * 1024
FAILED_STATUSES = ("failed", "cancelled", "timeout", "deleted")


class ProviderError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


class NotSent(ProviderError):
    """The request never reached WaveSpeed, so nothing can have been charged."""


class Rejected(ProviderError):
    """WaveSpeed refused the request."""


class Uncertain(ProviderError):
    """The request may have been accepted. It must not be sent again."""


def build_payload(prompt: str, photo_jpeg: bytes) -> dict:
    return {
        "prompt": prompt,
        "images": ["data:image/jpeg;base64," + base64.b64encode(photo_jpeg).decode()],
        "resolution": output.RESOLUTION,
        "aspect_ratio": output.ASPECT_RATIO,
        "output_format": output.FORMAT,
    }


def check_payload(payload: dict) -> None:
    """The last gate before money is spent: exactly the fixed output, or nothing."""
    fixed = {
        "resolution": output.RESOLUTION,
        "aspect_ratio": output.ASPECT_RATIO,
        "output_format": output.FORMAT,
    }
    unexpected = set(payload) - set(fixed) - {"prompt", "images"}
    if unexpected or any(payload.get(k) != v for k, v in fixed.items()) or len(payload["images"]) != 1:
        raise NotSent("unsupported_settings")


class WaveSpeedClient:
    def __init__(self, api_key, transport: httpx.AsyncBaseTransport | None = None):
        self._api_key = api_key  # SecretStr
        self._http = httpx.AsyncClient(
            transport=transport, timeout=httpx.Timeout(30, connect=10)
        )

    def _headers(self) -> dict:
        return {"Authorization": f"Bearer {self._api_key.get_secret_value()}"}

    async def submit(self, prompt: str, photo_jpeg: bytes) -> str:
        """Starts one paid generation. Never retried."""
        payload = build_payload(prompt, photo_jpeg)
        check_payload(payload)
        try:
            response = await self._http.post(f"{API}/{MODEL}", headers=self._headers(), json=payload)
        except (httpx.ConnectError, httpx.ConnectTimeout):
            raise NotSent("unreachable") from None
        except httpx.HTTPError:
            raise Uncertain("no_response") from None

        if 400 <= response.status_code < 500:
            raise Rejected(f"http_{response.status_code}")
        if response.status_code != 200:
            raise Uncertain(f"http_{response.status_code}")
        try:
            task_id = response.json()["data"]["id"]
        except (ValueError, KeyError, TypeError):
            raise Uncertain("bad_response") from None
        if not isinstance(task_id, str) or not task_id.replace("-", "").replace("_", "").isalnum():
            raise Uncertain("bad_response")
        return task_id

    async def poll(self, task_id: str) -> str | None:
        """The output URL when finished, None while running. Free to repeat."""
        try:
            response = await self._http.get(
                f"{API}/predictions/{task_id}/result", headers=self._headers()
            )
            response.raise_for_status()
            data = response.json()["data"]
            status = data["status"]
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            raise ProviderError("poll_failed") from None

        if status in FAILED_STATUSES:
            raise Rejected(f"task_{status}")
        if status != "completed":
            return None
        outputs = data.get("outputs") or []
        if not outputs or not isinstance(outputs[0], str):
            raise Rejected("no_output")
        # Exactly one output is used per visitor request
        return outputs[0]

    async def download(self, url: str) -> bytes:
        # The output host gets no API key
        if urlsplit(url).scheme != "https":
            raise ProviderError("bad_output_url")
        try:
            async with self._http.stream("GET", url) as response:
                response.raise_for_status()
                body = bytearray()
                async for chunk in response.aiter_bytes():
                    body.extend(chunk)
                    if len(body) > MAX_RESULT_BYTES:
                        raise ProviderError("output_too_large")
        except httpx.HTTPError:
            raise ProviderError("download_failed") from None
        return bytes(body)

    async def close(self) -> None:
        await self._http.aclose()

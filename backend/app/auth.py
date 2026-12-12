"""Which devices may use the booth.

Staff pair a tablet once: they open /api/pair on it and enter the pairing code
(KIOSK_TOKEN in backend/.env). The tablet then holds an HttpOnly, Secure cookie
that the kiosk's requests carry by themselves, so neither the code nor the cookie
is ever in the React app. Changing the code unpairs every device.
"""

import hashlib
import hmac
import time

COOKIE = "kiosk"
COOKIE_SECONDS = 90 * 24 * 60 * 60
MIN_TOKEN_LENGTH = 32
# Wrong or right, this many pairing attempts per minute in all
ATTEMPTS_PER_MINUTE = 5


def cookie_value(token: str) -> str:
    """Derived from the code, so the code itself is never stored on the device."""
    return hmac.new(token.encode(), b"vibrant-gujarat-kiosk-v1", hashlib.sha256).hexdigest()


def is_paired(cookie: str | None, token: str) -> bool:
    return bool(cookie) and hmac.compare_digest(cookie.encode(), cookie_value(token).encode())


def code_matches(entered: str, token: str) -> bool:
    return hmac.compare_digest(entered.encode(), token.encode())


class Attempts:
    def __init__(self):
        self.times: list[float] = []

    def allow(self) -> bool:
        now = time.monotonic()
        self.times = [t for t in self.times if t > now - 60]
        if len(self.times) >= ATTEMPTS_PER_MINUTE:
            return False
        self.times.append(now)
        return True


PAGE = """<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pair this tablet</title>
<body style="font:1.2rem system-ui;max-width:28rem;margin:3rem auto;padding:0 1rem">
<h1>Pair this tablet</h1>
<p>{message}</p>
<form method="post" action="/api/pair">
<p><input name="code" type="password" autocomplete="off" required style="font:inherit;width:100%"></p>
<p><button style="font:inherit;padding:.6rem 1.5rem">Pair</button></p>
</form>
"""

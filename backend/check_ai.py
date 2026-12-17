"""Says whether the booth is set up for real AI portraits. Costs nothing.

    npm run check-ai

It makes two read-only requests to WaveSpeed (balance and model list). It never
starts a generation, sends no photograph and never prints the key.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import httpx  # noqa: E402

from app.config import Settings  # noqa: E402
from app.output import ASPECT_RATIO, FORMAT, RESOLUTION  # noqa: E402
from app.prompts import SCENES  # noqa: E402
from app.wavespeed import API, MODEL  # noqa: E402


def main() -> None:
    settings = Settings()
    key = settings.wavespeed_api_key.get_secret_value()
    ready = True

    def report(name: str, ok: bool, detail: str) -> None:
        nonlocal ready
        ready = ready and ok
        print(f"{'ok ' if ok else 'NO '} {name:<22} {detail}")

    report("AI provider", settings.ai_provider == "wavespeed", settings.ai_provider)
    report("Paid generation", settings.paid_generation_enabled, "on" if settings.paid_generation_enabled else "off")
    report("Pairing code", len(settings.kiosk_token.get_secret_value()) >= 32, "set" if settings.kiosk_token.get_secret_value() else "missing")
    report("API key", bool(key), "set" if key else "missing")
    report("Templates with prompts", len(SCENES) == 10, str(len(SCENES)))
    report("Fixed output", True, f"{RESOLUTION}, {ASPECT_RATIO}, {FORMAT}, 1 image")

    if key:
        headers = {"Authorization": f"Bearer {key}"}
        try:
            balance = httpx.get(f"{API}/balance", headers=headers, timeout=30)
            accepted = balance.status_code == 200
            report("Key accepted", accepted, f"balance ${balance.json()['data']['balance']}" if accepted else f"HTTP {balance.status_code}")
            models = httpx.get(f"{API}/models", headers=headers, timeout=60).json().get("data", [])
            report("Model available", any(m.get("model_id") == MODEL for m in models), MODEL)
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            report("WaveSpeed reachable", False, "no usable answer")

    print(f"\nLimits: {settings.daily_generation_limit} paid portraits a day, {settings.per_minute_limit} a minute, one per visit.")
    print("READY: the next Continue on a paired tablet is a paid generation." if ready else "NOT READY for real portraits.")
    sys.exit(0 if ready else 1)


if __name__ == "__main__":
    main()

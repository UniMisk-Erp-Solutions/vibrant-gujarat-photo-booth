"""Local testing in one window: the booth API, plus the download pages on this
network so that a phone on the same Wi-Fi can open a QR link.

    npm run booth

Portraits are stored in backend/data/shares until their link expires. The
download pages are plain http, so this is for testing, not for an event.
"""

import os
import socket
import sys
import threading
from pathlib import Path

BACKEND = Path(__file__).resolve().parent
sys.path.insert(0, str(BACKEND))

import uvicorn  # noqa: E402

from app.config import Settings  # noqa: E402
from app.share_server import create_share_app  # noqa: E402

API_PORT, DOWNLOAD_PORT = 8000, 8001


def lan_address() -> str:
    """This computer's address on the local network. Nothing is sent."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
        try:
            probe.connect(("192.0.2.1", 9))
            return probe.getsockname()[0]
        except OSError:
            return "127.0.0.1"


def in_use(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        try:
            probe.bind(("127.0.0.1", port))
        except OSError:
            return True
    return False


def main() -> None:
    if in_use(API_PORT) or in_use(DOWNLOAD_PORT):
        sys.exit(
            f"Port {API_PORT} or {DOWNLOAD_PORT} is already in use. If `npm run dev` started the "
            "backend, stop it, run `npm run booth` first, then `npm run dev`."
        )
    # An address set in backend/.env or the environment is kept
    if not Settings().public_base_url:
        os.environ["PUBLIC_BASE_URL"] = f"http://{lan_address()}:{DOWNLOAD_PORT}"
    settings = Settings()
    print(f"QR download links: {settings.public_base_url}", flush=True)
    print(f"Paid generation: {'ON' if settings.paid_ready else 'off'}", flush=True)

    downloads = uvicorn.Server(
        uvicorn.Config(create_share_app(settings), host="0.0.0.0", port=DOWNLOAD_PORT)
    )
    threading.Thread(target=downloads.run, daemon=True).start()
    uvicorn.run("app.main:create_app", factory=True, host="127.0.0.1", port=API_PORT)


if __name__ == "__main__":
    main()

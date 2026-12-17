"""A server with the download pages and nothing else.

Run it where visitors' phones can reach it. It cannot start a generation and
holds no key; it only reads the portraits the booth server saved.

    uvicorn app.share_server:create_share_app --factory --app-dir backend --host 0.0.0.0 --port 8001
"""

import logging

from fastapi import FastAPI

from . import download
from .config import Settings
from .logs import HIDE_SECRETS
from .shares import Shares


def create_share_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    logging.getLogger("uvicorn.access").addFilter(HIDE_SECRETS)
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    app.include_router(download.router(Shares(settings.share_path, settings.download_ttl_minutes * 60)))
    return app

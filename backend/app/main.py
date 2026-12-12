"""HTTP API used by the kiosk.

The photo is sent as the raw request body, so it stays in memory: a multipart
upload would be spooled to a temporary file.
"""

import asyncio
import logging
import re
from contextlib import asynccontextmanager
from urllib.parse import parse_qs

from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response
from fastapi.responses import HTMLResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import auth, images, output
from .config import Settings
from .jobs import JobManager, RequestConflict
from .ledger import Ledger, LimitReached
from .prompts import SCENES
from .wavespeed import WaveSpeedClient

REQUEST_ID = re.compile(r"^[A-Za-z0-9-]{16,64}$")
NO_STORE = {"Cache-Control": "no-store"}
JOB_PATH = re.compile(r"(/api/generations/)[^/?\s]+")


class HideJobIds(logging.Filter):
    """A job ID in a logged path would be a working link to a visitor's image."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.args, tuple):
            record.args = tuple(
                JOB_PATH.sub(r"\1:id", arg) if isinstance(arg, str) else arg for arg in record.args
            )
        return True


HIDE_JOB_IDS = HideJobIds()


def create_app(settings: Settings | None = None, client: WaveSpeedClient | None = None) -> FastAPI:
    settings = settings or Settings()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    # httpx logs every URL at INFO, including private result links
    for name in ("httpx", "httpcore"):
        logging.getLogger(name).setLevel(logging.WARNING)
    logging.getLogger("uvicorn.access").addFilter(HIDE_JOB_IDS)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        provider = client
        if provider is None and settings.paid_ready:
            provider = WaveSpeedClient(settings.wavespeed_api_key)
        app.state.jobs = JobManager(settings, Ledger(settings.database_path), provider)
        logging.getLogger("photobooth").info(
            "provider=%s paid_generation=%s", settings.ai_provider, "on" if settings.paid_ready else "off"
        )
        yield
        await app.state.jobs.close()

    app = FastAPI(title="Vibrant Gujarat Photo Booth API", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    hosts = [host.strip() for host in settings.allowed_hosts.split(",") if host.strip()]
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=hosts)
    # Limits how many uploads are held in memory at once
    uploads = asyncio.Semaphore(4)
    token = settings.kiosk_token.get_secret_value()
    pairing = auth.Attempts()

    def paired(request: Request) -> None:
        if not settings.auth_required:
            return
        # Without a long code there is nothing to pair with: refuse everyone
        if len(token) < auth.MIN_TOKEN_LENGTH or not auth.is_paired(request.cookies.get(auth.COOKIE), token):
            raise HTTPException(401, detail={"code": "unavailable"})

    def pair_page(message: str, status: int = 200) -> HTMLResponse:
        return HTMLResponse(auth.PAGE.format(message=message), status, headers=NO_STORE)

    def describe(job) -> dict:
        return {"id": job.id, "status": job.status, "error": job.error, "placeholder": job.placeholder}

    def find(request: Request, job_id: str):
        job = request.app.state.jobs.get(job_id)
        if job is None:
            raise HTTPException(404, detail={"code": "not_found"})
        return job

    async def read_photo(request: Request) -> bytes:
        body = bytearray()
        async for chunk in request.stream():
            body.extend(chunk)
            if len(body) > settings.max_upload_bytes:
                raise HTTPException(413, detail={"code": "too_large"})
        return bytes(body)

    @app.get("/api/health")
    async def health():
        return {
            "status": "ok",
            "provider": settings.ai_provider,
            "paid_generation": settings.paid_ready,
            "output": {
                "resolution": output.RESOLUTION,
                "aspect_ratio": output.ASPECT_RATIO,
                "format": output.FORMAT,
                "count": output.COUNT,
            },
        }

    @app.get("/api/pair")
    async def pair_form(request: Request):
        if len(token) < auth.MIN_TOKEN_LENGTH:
            return pair_page("No pairing code is set on the booth computer.", 503)
        if auth.is_paired(request.cookies.get(auth.COOKIE), token):
            return pair_page("This tablet is already paired.")
        return pair_page("Staff only: enter the pairing code.")

    @app.post("/api/pair")
    async def pair(request: Request):
        if len(token) < auth.MIN_TOKEN_LENGTH:
            return pair_page("No pairing code is set on the booth computer.", 503)
        if not pairing.allow():
            return pair_page("Too many attempts. Wait a minute.", 429)
        body = bytearray()
        async for chunk in request.stream():
            body.extend(chunk)
            if len(body) > 4096:
                return pair_page("That is not a pairing code.", 413)
        entered = parse_qs(body.decode("utf-8", "replace")).get("code", [""])[0].strip()
        if not auth.code_matches(entered, token):
            logging.getLogger("photobooth").warning("pairing refused")
            return pair_page("That code is not right.", 401)
        response = pair_page("Paired. You can open the photo booth now.")
        response.set_cookie(
            auth.COOKIE,
            auth.cookie_value(token),
            max_age=auth.COOKIE_SECONDS,
            path="/api",
            secure=True,
            httponly=True,
            samesite="strict",
        )
        logging.getLogger("photobooth").info("a device was paired")
        return response

    @app.post("/api/generations", status_code=202, dependencies=[Depends(paired)])
    async def create(
        request: Request,
        content_type: str = Header(""),
        x_template_id: str = Header(""),
        x_request_id: str = Header(""),
    ):
        # Custom headers force a CORS preflight, which this API never approves,
        # so another website open in a browser cannot start a paid generation.
        if x_template_id not in SCENES:
            raise HTTPException(422, detail={"code": "unknown_template"})
        if not REQUEST_ID.match(x_request_id):
            raise HTTPException(422, detail={"code": "bad_request_id"})
        if content_type.split(";")[0].strip() not in ("image/png", "image/jpeg"):
            raise HTTPException(415, detail={"code": "unsupported_type"})
        if settings.ai_provider == "wavespeed" and not settings.paid_ready:
            raise HTTPException(503, detail={"code": "unavailable"})

        async with uploads:
            raw = await read_photo(request)
            try:
                photo = await asyncio.to_thread(images.prepare_photo, raw)
            except images.InvalidImage:
                raise HTTPException(422, detail={"code": "invalid_image"}) from None
            del raw

        try:
            job = await request.app.state.jobs.create(x_request_id, x_template_id, photo)
        except RequestConflict:
            raise HTTPException(409, detail={"code": "request_conflict"}) from None
        except LimitReached as error:
            logging.getLogger("photobooth").warning("limit reached: %s", error.limit)
            raise HTTPException(429, detail={"code": "limit"}) from None
        return describe(job)

    @app.get("/api/generations/{job_id}", dependencies=[Depends(paired)])
    async def status(request: Request, job_id: str, response: Response):
        response.headers.update(NO_STORE)
        return describe(find(request, job_id))

    @app.get("/api/generations/{job_id}/image", dependencies=[Depends(paired)])
    async def image(request: Request, job_id: str):
        job = find(request, job_id)
        if job.image is None:
            raise HTTPException(409, detail={"code": "not_ready"})
        return Response(job.image, media_type=job.media_type, headers=NO_STORE)

    @app.delete("/api/generations/{job_id}", status_code=204, dependencies=[Depends(paired)])
    async def discard(request: Request, job_id: str):
        request.app.state.jobs.discard(job_id)
        return Response(status_code=204)

    return app

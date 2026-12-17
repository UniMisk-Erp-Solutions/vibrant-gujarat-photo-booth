"""Temporary download links for finished portraits.

A portrait is kept on disk until its link expires, so a restart does not break a
link a visitor has already scanned. The file is named by a hash of the token:
neither the token nor anything about the visitor is written down.
"""

import hashlib
import json
import os
import re
import secrets
import time
from pathlib import Path

TOKEN = re.compile(r"^[A-Za-z0-9_-]{32,64}$")


class Shares:
    def __init__(self, directory: Path, ttl_seconds: float):
        self.directory = directory
        self.ttl = ttl_seconds
        directory.mkdir(parents=True, exist_ok=True)

    def _paths(self, token: str) -> tuple[Path, Path]:
        name = hashlib.sha256(token.encode()).hexdigest()
        return self.directory / f"{name}.png", self.directory / f"{name}.json"

    def create(self, image: bytes, placeholder: bool) -> tuple[str, float]:
        """Returns the token and the time the link stops working."""
        self.prune()
        token = secrets.token_urlsafe(32)
        picture, meta = self._paths(token)
        expires = time.time() + self.ttl
        temporary = picture.with_suffix(".tmp")
        temporary.write_bytes(image)
        os.replace(temporary, picture)
        meta.write_text(json.dumps({"expires": expires, "placeholder": placeholder}))
        return token, expires

    def get(self, token: str) -> tuple[Path, dict] | None:
        if not TOKEN.match(token):
            return None
        picture, meta = self._paths(token)
        try:
            info = json.loads(meta.read_text())
        except (OSError, ValueError):
            return None
        if info["expires"] <= time.time() or not picture.is_file():
            self._remove(meta)
            return None
        return picture, info

    def prune(self) -> None:
        """Deletes every expired portrait, and anything left half written."""
        now = time.time()
        for meta in self.directory.glob("*.json"):
            try:
                expired = json.loads(meta.read_text())["expires"] <= now
            except (OSError, ValueError, KeyError):
                expired = True
            if expired:
                self._remove(meta)
        for stray in [*self.directory.glob("*.png"), *self.directory.glob("*.tmp")]:
            try:
                if not stray.with_suffix(".json").exists() and stray.stat().st_mtime < now - 60:
                    stray.unlink()
            except OSError:
                pass

    def _remove(self, meta: Path) -> None:
        for path in (meta.with_suffix(".png"), meta):
            try:
                path.unlink(missing_ok=True)
            except OSError:
                pass  # in use on Windows: the next prune takes it

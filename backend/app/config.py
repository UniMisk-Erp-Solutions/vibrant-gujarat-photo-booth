"""Settings, read from environment variables and backend/.env."""

from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from .auth import MIN_TOKEN_LENGTH

BACKEND_DIR = Path(__file__).resolve().parent.parent
VARIATIONS_DIR = BACKEND_DIR.parent / "wildlife-template-variations"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", extra="ignore")

    # "wavespeed" makes real portraits and also needs the switch below. "mock" is
    # for tests and development only, and must be asked for.
    ai_provider: Literal["mock", "wavespeed"] = "wavespeed"
    paid_generation_enabled: bool = False
    wavespeed_api_key: SecretStr = SecretStr("")
    # Pairing code for tablets. Paid generation stays off without a long one.
    kiosk_token: SecretStr = SecretStr("")

    # Spending limits. They apply to paid requests only.
    daily_generation_limit: int = Field(20, ge=0)
    per_minute_limit: int = Field(4, ge=0)
    max_concurrent_generations: int = Field(2, ge=1)
    max_attempts_per_photo: int = Field(2, ge=1)

    # Where the 60 prompt files are (see variations.py)
    prompt_variations_path: Path = VARIATIONS_DIR

    # Turns away a photograph with no face in it, before anything is paid for.
    # Only tests and the fake-camera browser runs switch it off.
    require_face: bool = True

    job_timeout_seconds: float = 150
    poll_interval_seconds: float = 2
    result_ttl_seconds: float = 600
    mock_delay_seconds: float = 8

    max_upload_bytes: int = 15 * 1024 * 1024
    # Host names the API answers to; blocks DNS-rebinding from other web pages
    allowed_hosts: str = "localhost,127.0.0.1"
    database_path: Path = BACKEND_DIR / "data" / "usage.db"
    # Supabase (hosted PostgreSQL) for the usage log. When both are set it is used
    # instead of the SQLite file above. The key is a secret: backend/.env only.
    supabase_url: str = ""
    supabase_service_key: SecretStr = SecretStr("")

    # QR download. The address visitors' phones use to reach the download pages,
    # such as https://booth.example.com. Empty means QR download is not set up.
    public_base_url: str = ""
    download_ttl_minutes: float = Field(60, gt=0, le=7 * 24 * 60)
    share_path: Path = BACKEND_DIR / "data" / "shares"

    @field_validator("public_base_url")
    @classmethod
    def web_address(cls, value: str) -> str:
        value = value.strip().rstrip("/")
        parts = urlsplit(value)
        if value and (parts.scheme not in ("http", "https") or not parts.hostname or parts.query or parts.fragment):
            raise ValueError("PUBLIC_BASE_URL must be an http or https address")
        return value

    @field_validator("supabase_url")
    @classmethod
    def supabase_address(cls, value: str) -> str:
        value = value.strip().rstrip("/")
        if value and urlsplit(value).scheme != "https":
            raise ValueError("SUPABASE_URL must be an https address")
        return value

    @property
    def use_supabase(self) -> bool:
        return bool(self.supabase_url) and bool(self.supabase_service_key.get_secret_value())

    @property
    def auth_required(self) -> bool:
        """Always for the paid provider, and whenever a pairing code is set."""
        return self.ai_provider == "wavespeed" or bool(self.kiosk_token.get_secret_value())

    @property
    def paid_ready(self) -> bool:
        return (
            self.ai_provider == "wavespeed"
            and self.paid_generation_enabled
            and bool(self.wavespeed_api_key.get_secret_value())
            and len(self.kiosk_token.get_secret_value()) >= MIN_TOKEN_LENGTH
        )

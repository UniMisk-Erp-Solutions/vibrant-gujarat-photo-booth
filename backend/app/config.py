"""Settings, read from environment variables and backend/.env."""

from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

from .auth import MIN_TOKEN_LENGTH

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", extra="ignore")

    # "mock" never contacts WaveSpeed. "wavespeed" also needs the switch below.
    ai_provider: Literal["mock", "wavespeed"] = "mock"
    paid_generation_enabled: bool = False
    wavespeed_api_key: SecretStr = SecretStr("")
    # Pairing code for tablets. Paid generation stays off without a long one.
    kiosk_token: SecretStr = SecretStr("")

    # Spending limits. They apply to paid requests only.
    daily_generation_limit: int = Field(20, ge=0)
    per_minute_limit: int = Field(4, ge=0)
    max_concurrent_generations: int = Field(2, ge=1)
    max_attempts_per_photo: int = Field(2, ge=1)

    job_timeout_seconds: float = 150
    poll_interval_seconds: float = 2
    result_ttl_seconds: float = 600
    mock_delay_seconds: float = 8

    max_upload_bytes: int = 15 * 1024 * 1024
    # Host names the API answers to; blocks DNS-rebinding from other web pages
    allowed_hosts: str = "localhost,127.0.0.1"
    database_path: Path = BACKEND_DIR / "data" / "usage.db"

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

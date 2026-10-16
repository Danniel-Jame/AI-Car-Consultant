from functools import lru_cache
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_JWT_SECRET = "09d25e094faa6ca2556c818166b7a9563b93f7099f6f0f4caa6cf63b88e8d3e7"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # App
    app_name: str = "AI20K Agent"
    app_env: Literal["development", "production", "test"] = "development"
    app_port: int = Field(default=8000, ge=1, le=65535)
    app_host: str = "0.0.0.0"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    cors_origins: str = "http://localhost:3000"
    consultant_api_key: str = ""
    jwt_secret_key: str = DEV_JWT_SECRET
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 1440  # 24 hours

    # Observability (Sentry). Empty DSN disables it (local dev, tests, CI).
    sentry_dsn: str = ""
    sentry_traces_sample_rate: float = Field(default=0.1, ge=0.0, le=1.0)
    app_release: str = ""

    # Abuse protection (per client IP, in-process; see src/services/rate_limit.py)
    rate_limit_enabled: bool = True
    # Only enable behind a proxy that overwrites X-Real-IP (the bundled nginx does).
    trust_proxy_headers: bool = False
    login_rate_per_minute: int = Field(default=10, ge=1)
    register_rate_per_hour: int = Field(default=10, ge=1)
    chat_rate_per_minute: int = Field(default=30, ge=1)
    # Caps guest (signed-out) AI turns per IP, whatever guest_client_id is sent.
    guest_chat_per_ip_per_day: int = Field(default=30, ge=1)
    customer_password_min_length: int = Field(default=8, ge=1, le=72)
    staff_password_min_length: int = Field(default=12, ge=1, le=72)
    staff_lockout_attempts: int = Field(default=5, ge=1)
    staff_lockout_minutes: int = Field(default=15, ge=1)

    # LLM
    openai_api_key: str = ""
    openai_base_url: str | None = None
    google_api_key: str = ""
    llm_provider: Literal["openai", "gemini"] = "openai"
    model_name: str = "gpt-6-luna"
    llm_temperature: float = Field(default=0.7, ge=0.0, le=2.0)
    # Vehicle Intelligence model routing (empty = reuse model_name).
    vehicle_intel_model: str = ""
    vehicle_intel_strong_model: str = ""

    # Database
    database_url: str = "postgresql+psycopg2://p088:p088_local_password@localhost:5433/p088"

    @field_validator("database_url")
    @classmethod
    def normalize_database_url(cls, v: str) -> str:
        if v.startswith("postgresql://"):
            return v.replace("postgresql://", "postgresql+psycopg2://", 1)
        return v

    # Optional cache infrastructure. PostgreSQL remains the source of truth.
    redis_url: str | None = None
    cache_enabled: bool = False

    # Vector Store
    chroma_persist_dir: str = "./data/chroma"


@lru_cache
def get_settings() -> Settings:
    return Settings()

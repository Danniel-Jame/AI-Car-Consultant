from functools import lru_cache
from typing import Literal

from pydantic import Field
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

    # Optional cache infrastructure. PostgreSQL remains the source of truth.
    redis_url: str | None = None
    cache_enabled: bool = False

    # Vector Store
    chroma_persist_dir: str = "./data/chroma"


@lru_cache
def get_settings() -> Settings:
    return Settings()

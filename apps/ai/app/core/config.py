from __future__ import annotations

import re
from functools import lru_cache
from typing import Literal

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_PLACEHOLDER_PATTERN = re.compile(r"(REPLACE_WITH|CHANGE_ME|EXAMPLE_SECRET|dev_internal_shared_secret)", re.I)


class Settings(BaseSettings):
    """Validated runtime settings for the Aashvo AI microservice."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=True,
    )

    APP_ENV: Literal["development", "test", "staging", "production"] = "development"
    APP_PORT: int = Field(default=8001, ge=1, le=65535)
    LOG_LEVEL: str = "INFO"

    DATABASE_URL: str | None = None
    AI_INTERNAL_SHARED_SECRET: str = "dev_internal_shared_secret_change_in_staging_and_prod_32c"

    GEMINI_API_KEY: str | None = None
    GEMINI_CHAT_MODEL: str = "gemini-2.5-flash"
    GEMINI_VISION_MODEL: str = "gemini-2.5-flash"
    GEMINI_EMBEDDING_MODEL: str = "gemini-embedding-001"
    GEMINI_EMBEDDING_DIM: int = Field(default=768, ge=128, le=3072)
    GEMINI_TIMEOUT_SECONDS: float = Field(default=20.0, ge=1.0, le=120.0)
    GEMINI_EMBED_TIMEOUT_SECONDS: float = Field(default=10.0, ge=1.0, le=60.0)

    LANGFUSE_PUBLIC_KEY: str | None = None
    LANGFUSE_SECRET_KEY: str | None = None
    LANGFUSE_HOST: str = "https://cloud.langfuse.com"
    LANGFUSE_PROMPT_VERSION: str = "aashvo-v1.0.0"

    AI_MAX_INPUT_CHARS: int = Field(default=4000, ge=256, le=20000)
    AI_MAX_OUTPUT_TOKENS: int = Field(default=1024, ge=128, le=4096)
    AI_MAX_IMAGE_BYTES: int = Field(default=5 * 1024 * 1024, ge=1024, le=10 * 1024 * 1024)
    AI_ALLOWED_IMAGE_HOSTS: str = "images.unsplash.com,assets.aashvo.in,cdn.staging.aashvo.in"
    AI_RATE_LIMIT_PER_MINUTE: int = Field(default=60, ge=5, le=1000)

    @field_validator("GEMINI_API_KEY", "LANGFUSE_PUBLIC_KEY", "LANGFUSE_SECRET_KEY", "DATABASE_URL", mode="before")
    @classmethod
    def _empty_to_none(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = str(value).strip()
        return stripped or None

    @property
    def allowed_image_hosts(self) -> set[str]:
        return {h.strip().lower() for h in self.AI_ALLOWED_IMAGE_HOSTS.split(",") if h.strip()}

    @property
    def has_live_gemini(self) -> bool:
        return bool(self.GEMINI_API_KEY and not _PLACEHOLDER_PATTERN.search(self.GEMINI_API_KEY))

    @property
    def has_langfuse(self) -> bool:
        return bool(self.LANGFUSE_PUBLIC_KEY and self.LANGFUSE_SECRET_KEY)

    @model_validator(mode="after")
    def _validate_hosted_security(self) -> Settings:
        if self.APP_ENV in ("staging", "production"):
            secret = self.AI_INTERNAL_SHARED_SECRET or ""
            if len(secret) < 32 or _PLACEHOLDER_PATTERN.search(secret):
                raise ValueError(
                    "AI_INTERNAL_SHARED_SECRET must be >= 32 random chars without placeholder markers in staging/production"
                )
            if not self.DATABASE_URL:
                raise ValueError("DATABASE_URL is required in staging/production")
        return self


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()

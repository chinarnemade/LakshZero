
"""Portable application configuration."""

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


# Repository root / bodyzero directory
PROJECT_ROOT = Path(__file__).resolve().parents[3]
PIPELINE_ROOT = PROJECT_ROOT / "bodyzero"


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql://bodyzero@localhost:5432/bodyzero"
    SECRET_KEY: str = ""
    ALGORITHM: str = "HS256"

    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    OTP_EXPIRE_MINUTES: int = 10
    OTP_MAX_ATTEMPTS: int = 5
    OTP_RESEND_SECONDS: int = 60

    PIPELINE_RESULTS_PATH: str = str(PIPELINE_ROOT / "results")
    PIPELINE_VIDEOS_PATH: str = str(PIPELINE_ROOT / "videos")

    FRONTEND_URL: str = "http://localhost:5173"

    # Local AI configuration (Ollama)
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "qwen3:4b-instruct"
    OLLAMA_TIMEOUT: int = 240

    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
    )


settings = Settings()

if len(settings.SECRET_KEY) < 32:
    raise RuntimeError(
        "Set SECRET_KEY (32+ random characters) in backend/.env"
    )

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    """Application settings loaded from environment variables or defaults."""

    APP_NAME: str = "Sportsmela API"
    API_PREFIX: str = "/api"
    # Defaults to local SQLite for zero-config dev; set DATABASE_URL to
    # postgresql+psycopg://user:pass@localhost:5432/sportsmela in production.
    DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'sportsmela.db').as_posix()}"
    JWT_SECRET_KEY: str = "sportsmela-dev-secret-change-in-production-9f8a7b6c"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24
    UPLOAD_DIR: Path = BASE_DIR / "uploads"
    CORS_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ]

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
(settings.UPLOAD_DIR / "players").mkdir(parents=True, exist_ok=True)
(settings.UPLOAD_DIR / "teams").mkdir(parents=True, exist_ok=True)
(settings.UPLOAD_DIR / "leagues").mkdir(parents=True, exist_ok=True)

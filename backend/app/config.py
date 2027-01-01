from functools import lru_cache
from pathlib import Path

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[1] / ".env", extra="ignore"
    )
    mongodb_uri: str = "mongodb://127.0.0.1:27017"
    mongodb_database: str = "studytrack"
    jwt_secret: str = Field(min_length=32)
    jwt_ttl_minutes: int = Field(default=480, ge=5, le=1440)
    cookie_secure: bool = False
    allowed_origins: list[str] = ["http://127.0.0.1:5173", "http://localhost:5173"]
    youtube_api_key: str = ""
    max_import_videos: int = Field(default=2000, ge=1, le=5000)
    openai_api_key: SecretStr = SecretStr("")
    openai_quiz_model: str = "gpt-6.1-terra"

    @field_validator("jwt_secret")
    @classmethod
    def reject_placeholder(cls, value: str) -> str:
        if value.startswith("replace-"):
            raise ValueError("Generate a unique JWT_SECRET before starting the API.")
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()

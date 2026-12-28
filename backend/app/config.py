
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Application
    app_name: str = "BYTE AI API"
    environment: str = "development"
    api_v1_prefix: str = "/api/v1"

    # Supabase
    supabase_url: str
    supabase_anon_key: str

    # CORS
    cors_origins: str = "http://localhost:5500,http://127.0.0.1:5500"

    # AI Provider API Keys
    gemini_api_key: str | None = None
    openai_api_key: str | None = None
    groq_api_key: str | None = None

    # AI Provider Models
    gemini_model: str = "gemini-3.5-flash-lite"
    openai_model: str = "gpt-4.1-mini"
    groq_model: str = "openai/gpt-oss-120b"

    # AI Configuration
    ai_timeout: int = 60
    ai_max_retries: int = 2

    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore"
    )

    @property
    def allowed_origins(self) -> list[str]:
        return [
            origin.strip()
            for origin in self.cors_origins.split(",")
            if origin.strip()
        ]


@lru_cache
def get_settings() -> Settings:
    return Settings()

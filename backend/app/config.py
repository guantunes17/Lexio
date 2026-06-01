from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://lexio:lexio_password@localhost:5432/lexio"
    redis_url: str = "redis://localhost:6379/0"
    qdrant_url: str = "http://localhost:6333"

    openai_api_key: str = ""

    google_client_id: str = ""
    google_client_secret: str = ""
    github_client_id: str = ""
    github_client_secret: str = ""

    nextauth_secret: str = "change-me"
    jwt_secret_key: str = "change-me-jwt"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 10080  # 7 days

    # Email (Resend)
    resend_api_key: str = ""
    resend_from_email: str = "noreply@resend.dev"
    frontend_url: str = "http://localhost:3000"

    admin_email: str = ""
    log_level: str = "INFO"
    max_concurrent_processing: int = 2

    next_public_api_url: str = "http://localhost:8000"


settings = Settings()

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Values come from the environment, then from the .env file in the repo root."""

    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore")

    app_env: str = "local"  # local, test or live
    database_url: str = ""  # empty: a private Postgres starts in backend/.pg
    web_origin: str = "http://localhost:5173"
    reader: str = "gemini"  # gemini or fake
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    embedding_model: str = "gemini-embedding-2"
    scans_per_user: int = 10
    scans_per_app: int = 240  # one retry each still fits the free 500 requests a day
    grams_widen: float = 0.25  # the AI's own range was too narrow in the first test
    telegram_bot_token: str = ""
    telegram_bot_name: str = ""
    telegram_webhook_secret: str = ""
    proxy_secret: str = ""  # the same value in Vercel, see caller_address; empty: the header is ignored
    owner_email: str = ""  # the account that decides about rewards, and gets the email; empty: nobody can ask
    rewards_month_pesos: int = 200  # the most in one month for the whole app
    resend_api_key: str = ""  # empty: no email
    mail_from: str = "Evexia <onboarding@resend.dev>"

    @property
    def is_live(self) -> bool:
        return self.app_env == "live"


@lru_cache
def settings() -> Settings:
    return Settings()

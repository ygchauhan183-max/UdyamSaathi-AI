import os
from datetime import timedelta
from dotenv import load_dotenv

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
load_dotenv(os.path.join(BASE_DIR, ".env"))
load_dotenv(os.path.join(BASE_DIR, "backend", ".env"))


def _as_bool(value: str | None, default: bool = False) -> bool:
    if value is None or value.strip() == "":
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _normalize_database_url(raw_url: str | None) -> str:
    default_sqlite = f"sqlite:///{os.path.join(BASE_DIR, 'backend', 'udyamsathi.db')}"
    if not raw_url or not raw_url.strip():
        return default_sqlite
    url = raw_url.strip()
    if url.startswith("postgres://"):
        return "postgresql://" + url[len("postgres://") :]
    return url


def _build_cors_origins(is_production: bool) -> list[str]:
    dev_defaults = ["http://localhost:5173", "http://127.0.0.1:5173"]
    raw = os.environ.get("CORS_ORIGINS", "")
    parsed = [
        origin.strip().rstrip("/")
        for origin in raw.split(",")
        if origin.strip() and origin.strip() != "*"
    ]
    if is_production:
        return parsed
    if not parsed:
        return dev_defaults
    for origin in dev_defaults:
        if origin not in parsed:
            parsed.append(origin)
    return parsed


_WEAK_SECRET_MARKERS = {
    "",
    "dev-only-change-me-before-production-32bytes!",
    "replace-with-a-long-random-secret-key-at-least-32-chars",
    "change-me",
    "secret",
}


def validate_production_config(app_config: dict) -> None:
    """Fail fast in production if SECRET_KEY is missing, weak, or a placeholder."""
    if app_config.get("TESTING") or not app_config.get("IS_PRODUCTION"):
        return
    secret = str(app_config.get("SECRET_KEY") or "").strip()
    if secret in _WEAK_SECRET_MARKERS or len(secret) < 32 or secret.lower().startswith("replace-with"):
        raise RuntimeError(
            "Production startup blocked: set a strong SECRET_KEY (>= 32 random characters) in environment variables."
        )


_FLASK_ENV = os.environ.get("FLASK_ENV", "development").strip().lower()
_IS_PRODUCTION = _FLASK_ENV == "production"


class Config:
    FLASK_ENV = _FLASK_ENV
    IS_PRODUCTION = _IS_PRODUCTION
    DEBUG = False if _IS_PRODUCTION else _as_bool(os.environ.get("FLASK_DEBUG"), False)

    SECRET_KEY = os.environ.get("SECRET_KEY") or (
        "" if _IS_PRODUCTION else "dev-only-change-me-before-production-32bytes!"
    )
    SQLALCHEMY_DATABASE_URI = _normalize_database_url(os.environ.get("DATABASE_URL"))
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {"pool_pre_ping": True}

    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = _as_bool(
        os.environ.get("SESSION_COOKIE_SECURE"), default=_IS_PRODUCTION
    )
    PERMANENT_SESSION_LIFETIME = timedelta(days=14)

    CORS_ORIGINS = _build_cors_origins(_IS_PRODUCTION)

    FRONTEND_DIST_DIR = os.environ.get(
        "FRONTEND_DIST_DIR",
        os.path.join(BASE_DIR, "frontend", "dist"),
    )

    GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
    GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()

    SMTP_HOST = os.environ.get("SMTP_HOST", "").strip()
    SMTP_PORT = int(os.environ.get("SMTP_PORT", "587") or 587)
    SMTP_USER = os.environ.get("SMTP_USER", "").strip()
    SMTP_PASS = os.environ.get("SMTP_PASS", "").strip()
    SMTP_FROM = os.environ.get("SMTP_FROM", "").strip()
    APP_BASE_URL = os.environ.get("APP_BASE_URL", "http://localhost:5173").strip().rstrip("/")

    EMAIL_CHECK_MX = _as_bool(os.environ.get("EMAIL_CHECK_MX"), True)

    RATELIMIT_STORAGE_URI = os.environ.get("RATELIMIT_STORAGE_URI", "memory://")
    RATELIMIT_HEADERS_ENABLED = True
    CSRF_ENABLED = True
    TESTING = False

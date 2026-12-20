import os
import sys
import pytest

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from app import create_app
from app.extensions import db
from seed import seed_database


@pytest.fixture()
def app():
    app = create_app(
        {
            "TESTING": True,
            "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:",
            "SECRET_KEY": "test-secret-key-for-pytest-only-32chars!",
            "GEMINI_API_KEY": "",
            "SMTP_HOST": "",
            "SMTP_USER": "",
            "SMTP_PASS": "",
            "EMAIL_CHECK_MX": False,
            "RATELIMIT_ENABLED": False,
        }
    )
    with app.app_context():
        db.create_all()
        seed_database()
        yield app
        db.session.remove()
        db.drop_all()


@pytest.fixture()
def client(app):
    return app.test_client()


def get_csrf(client) -> str:
    res = client.get("/api/auth/csrf")
    assert res.status_code == 200
    return res.get_json()["csrf_token"]


def register_and_login(client, username: str, password: str = "StrongPass123!"):
    csrf = get_csrf(client)
    res = client.post(
        "/api/auth/register",
        json={
            "display_name": username.split("@")[0],
            "username_or_email": username,
            "password": password,
            "preferred_language": "en",
            "consent_accepted": True,
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 201
    data = res.get_json()
    return data["user"], data["profile"], data["csrf_token"]

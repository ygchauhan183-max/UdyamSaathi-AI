from datetime import datetime, timedelta, timezone
from app.extensions import db
from app.models import User
from app.services.email_service import (
    build_verification_url,
    generate_verification_token,
    validate_email_address,
)
from tests.conftest import get_csrf


def test_email_syntax_typo_and_disposable_rejected(client):
    csrf = get_csrf(client)
    bad_cases = [
        ("abc", "invalid_syntax"),
        ("test@gmial.com", "domain_typo"),
        ("fake@mailinator.com", "disposable_domain"),
        ("user@example.com", "disposable_domain"),
        ("a..b@gmail.com", "invalid_syntax"),
    ]
    for email, expected_code in bad_cases:
        res = client.post(
            "/api/auth/register",
            json={
                "display_name": "Test",
                "username_or_email": email,
                "password": "StrongPassword123!",
                "preferred_language": "en",
                "consent_accepted": True,
            },
            headers={"X-CSRF-Token": csrf},
        )
        assert res.status_code == 400, f"Expected 400 for {email}, got {res.status_code}"
        body = res.get_json()
        assert body["error_code"] == expected_code
        assert body["field"] == "email"
        if email == "test@gmial.com":
            assert body["suggestion"] == "test@gmail.com"


def test_nonexistent_domain_rejected_when_mx_fails(monkeypatch):
    def fake_mx(domain, timeout=2.5):
        return False, True

    monkeypatch.setattr("app.services.email_service._has_valid_mx", fake_mx)
    res = validate_email_address("user@nonexistentdomain99999.xyz", check_mx=True)
    assert res.valid is False
    assert res.error_code == "domain_not_found"


def test_token_hashing_verify_single_use_and_expiry(app, client):
    csrf = get_csrf(client)
    res = client.post(
        "/api/auth/register",
        json={
            "display_name": "Founder",
            "username_or_email": "ygchauhyutyrf@gmail.com",
            "password": "StrongPassword123!",
            "preferred_language": "en",
            "consent_accepted": True,
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 201
    data = res.get_json()
    assert data["user"]["email_verified"] is False
    assert data["smtp_configured"] is False
    assert data["verification_sent"] is False
    assert data["verification_email_status"] == "not_configured"

    # Duplicate email returns 409
    dup = client.post(
        "/api/auth/register",
        json={
            "display_name": "Founder",
            "username_or_email": "YGCHAUHYUTYRF@gmail.com",
            "password": "StrongPassword123!",
            "preferred_language": "en",
            "consent_accepted": True,
        },
        headers={"X-CSRF-Token": data["csrf_token"]},
    )
    assert dup.status_code == 409

    # Raw token must NOT be stored in DB; expired token must fail cleanly
    with app.app_context():
        user = User.query.filter_by(username_or_email="ygchauhyutyrf@gmail.com").first()
        expired_raw, expired_hash, _ = generate_verification_token()
        assert expired_raw != expired_hash
        user.email_verify_token_hash = expired_hash
        user.email_verify_expires_at = datetime.now(timezone.utc) - timedelta(minutes=5)
        db.session.commit()

    exp_res = client.get(f"/api/auth/verify-email?token={expired_raw}")
    assert exp_res.status_code == 400
    assert exp_res.get_json()["status"] == "expired"

    # Valid token verifies user, populates email_verified_at, and clears token fields
    with app.app_context():
        user = User.query.filter_by(username_or_email="ygchauhyutyrf@gmail.com").first()
        raw_token, token_hash, expires_at = generate_verification_token()
        user.email_verify_token_hash = token_hash
        user.email_verify_expires_at = expires_at
        db.session.commit()
        assert user.email_verify_token_hash != raw_token

    verify = client.get(f"/api/auth/verify-email?token={raw_token}")
    assert verify.status_code == 200
    vdata = verify.get_json()
    assert vdata["verified"] is True
    assert vdata["status"] == "verified"
    assert vdata["user"]["email_verified"] is True
    assert vdata["user"]["email_verified_at"] is not None

    # Reusing the same token must fail cleanly (single-use)
    reuse = client.post("/api/auth/verify-email", json={"token": raw_token}, headers={"X-CSRF-Token": data["csrf_token"]})
    assert reuse.status_code == 400
    assert reuse.get_json()["verified"] is False


def test_resend_cooldown_enforced_when_smtp_configured(app, client, monkeypatch):
    app.config["SMTP_HOST"] = "smtp.gmail.com"
    app.config["SMTP_USER"] = "sender@gmail.com"
    app.config["SMTP_PASS"] = "abcd efgh ijkl mnop"
    app.config["APP_BASE_URL"] = "https://udyamsathi.example"

    sent_calls = []

    def fake_send(to_email, display_name, raw_token, lang="en"):
        sent_calls.append(build_verification_url(raw_token))
        return {"status": "sent", "sent": True, "reason": None}

    monkeypatch.setattr("app.routes.auth.send_verification_email", fake_send)

    csrf = get_csrf(client)
    reg = client.post(
        "/api/auth/register",
        json={
            "display_name": "Cooldown User",
            "username_or_email": "cooldown_user@gmail.com",
            "password": "StrongPassword123!",
            "preferred_language": "en",
            "consent_accepted": True,
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert reg.status_code == 201
    rdata = reg.get_json()
    assert rdata["verification_email_status"] == "sent"
    assert rdata["user"]["email_verified"] is False
    assert sent_calls[0].startswith("https://udyamsathi.example/verify-email?token=")

    # Immediate resend must return 429 cooldown
    spam = client.post(
        "/api/auth/resend-verification",
        headers={"X-CSRF-Token": rdata["csrf_token"]},
    )
    assert spam.status_code == 429
    assert spam.get_json()["retry_after_seconds"] > 0


def test_guest_demo_mode_still_works(client):
    csrf = get_csrf(client)
    g = client.post(
        "/api/auth/guest",
        json={"preferred_language": "en", "consent_accepted": True},
        headers={"X-CSRF-Token": csrf},
    )
    assert g.status_code == 201
    assert g.get_json()["authenticated"] is True
    assert g.get_json()["user"]["is_guest"] is True

from app.models import ChatMessage, SecurityAuditLog
from app.services.redaction import redact_sensitive_text
from tests.conftest import register_and_login


def test_redaction_masks_aadhaar_pan_and_otp():
    raw = "My Aadhaar is 1234 5678 9012, PAN is ABCDE1234F, and OTP is 482910."
    res = redact_sensitive_text(raw)
    assert res.redacted is True
    assert "1234 5678 9012" not in res.cleaned_text
    assert "ABCDE1234F" not in res.cleaned_text
    assert "482910" not in res.cleaned_text
    assert "[REDACTED]" in res.cleaned_text
    assert "[REDACTED_OTP_PIN]" in res.cleaned_text


def test_redaction_preserves_normal_business_budget():
    normal = "I want to start a pickle business in Jaipur with budget 15000 rupees."
    res = redact_sensitive_text(normal)
    assert res.redacted is False
    assert res.cleaned_text == normal


def test_chat_endpoint_redacts_before_db_save(app, client):
    _, _, csrf = register_and_login(client, "founder_redact@gmail.com")
    resp = client.post(
        "/api/chat/message",
        json={"message": "My Aadhaar 9876-5432-1098 and PAN ZZZZZ9999A", "language": "en"},
        headers={"X-CSRF-Token": csrf},
    )
    assert resp.status_code == 201
    data = resp.get_json()
    assert data["redacted"] is True
    assert "9876-5432-1098" not in data["user_message"]["content_text"]
    assert "ZZZZZ9999A" not in data["user_message"]["content_text"]
    assert data["user_message"]["redacted_sensitive_flag"] is True

    with app.app_context():
        saved = ChatMessage.query.filter_by(id=data["user_message"]["id"]).first()
        assert "9876-5432-1098" not in saved.content_text
        audit = SecurityAuditLog.query.filter_by(event_type="sensitive_input_redacted").first()
        assert audit is not None

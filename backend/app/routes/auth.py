import hmac
import math
import secrets
from datetime import datetime, timezone
from flask import Blueprint, current_app, g, jsonify, request
from ..extensions import db, limiter
from ..models import User
from ..security import (
    ensure_csrf_token,
    get_current_user,
    get_or_create_primary_profile,
    hash_password,
    log_security_event,
    login_user_session,
    logout_user_session,
    require_auth,
    verify_password,
)
from ..services.ai_service import get_ai_status
from ..services.email_service import (
    generate_verification_token,
    hash_verification_token,
    is_smtp_configured,
    send_verification_email,
    validate_email_address,
)
from ..services.redaction import redact_sensitive_text
from ..services.validators import ValidationError, clean_bool, clean_enum, clean_str

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

RESEND_COOLDOWN_SECONDS = 60


def _auth_meta() -> dict:
    return {
        "ai_status": get_ai_status(),
        "smtp_configured": is_smtp_configured(),
    }


def _email_error_response(validation_result, lang: str = "en", status: int = 400):
    msg = validation_result.error_hi if lang == "hi" else validation_result.error_en
    return (
        jsonify(
            {
                "error": msg,
                "error_en": validation_result.error_en,
                "error_hi": validation_result.error_hi,
                "error_code": validation_result.error_code,
                "suggestion": validation_result.suggestion,
                "field": "email",
            }
        ),
        status,
    )


def _verification_notice(status: str, lang: str) -> str:
    if status == "sent":
        return (
            "सत्यापन लिंक आपके ईमेल पर भेजा गया है। कृपया अपना इनबॉक्स और स्पैम/प्रमोशन फ़ोल्डर जांचें।"
            if lang == "hi"
            else "A verification link has been sent to your email. Please check your Inbox and Spam/Promotions folder."
        )
    if status == "not_configured":
        return (
            "अकाउंट बन गया (ईमेल असत्यापित)। असली सत्यापन ईमेल चालू करने के लिए .env में SMTP कीज़ जोड़ें।"
            if lang == "hi"
            else "Account created (Email Unverified). Add SMTP keys in .env to enable real verification emails."
        )
    return (
        "अकाउंट बन गया (ईमेल असत्यापित), लेकिन सत्यापन ईमेल अभी भेजा नहीं जा सका।"
        if lang == "hi"
        else "Account created (Email Unverified), though the verification email could not be sent right now."
    )


def _remaining_cooldown(sent_at: datetime | None) -> int:
    if sent_at is None:
        return 0
    ts = sent_at.replace(tzinfo=timezone.utc) if sent_at.tzinfo is None else sent_at
    elapsed = (datetime.now(timezone.utc) - ts).total_seconds()
    remaining = RESEND_COOLDOWN_SECONDS - elapsed
    return int(math.ceil(remaining)) if remaining > 0 else 0


@auth_bp.get("/csrf")
def get_csrf():
    return jsonify({"csrf_token": ensure_csrf_token()})


@auth_bp.get("/me")
def me():
    user = get_current_user()
    token = ensure_csrf_token()
    meta = _auth_meta()
    if user is None:
        return jsonify(
            {
                "authenticated": False,
                "user": None,
                "profile": None,
                "csrf_token": token,
                **meta,
            }
        )
    profile = get_or_create_primary_profile(user)
    return jsonify(
        {
            "authenticated": True,
            "user": user.to_dict(),
            "profile": profile.to_dict(),
            "csrf_token": token,
            **meta,
        }
    )


@auth_bp.post("/check-email")
@limiter.limit("60 per minute")
def check_email():
    data = request.get_json(silent=True) or {}
    raw_email = data.get("email", "")
    lang = "hi" if data.get("preferred_language") == "hi" else "en"
    check_mx = bool(current_app.config.get("EMAIL_CHECK_MX", True))
    res = validate_email_address(raw_email, check_mx=check_mx)
    if not res.valid:
        return _email_error_response(res, lang=lang, status=400)
    return jsonify(
        {
            "valid": True,
            "normalized_email": res.normalized_email,
            "mx_checked": res.mx_checked,
            "smtp_configured": is_smtp_configured(),
        }
    )


@auth_bp.post("/guest")
@limiter.limit("30 per hour")
def guest_login():
    data = request.get_json(silent=True) or {}
    try:
        lang = clean_enum(data.get("preferred_language"), "preferred_language", {"en", "hi"}, default="en")
        consent = clean_bool(data.get("consent_accepted"), "consent_accepted", default=False)
    except ValidationError as err:
        return jsonify({"error": str(err)}), 400

    if not consent:
        return jsonify({"error": "Privacy consent is required before starting."}), 400

    guest_code = secrets.token_hex(6)
    user = User(
        display_name="Guest Founder" if lang == "en" else "अतिथि उद्यमी",
        username_or_email=f"guest_{guest_code}@guest.local",
        password_hash=hash_password(secrets.token_urlsafe(24)),
        preferred_language=lang,
        is_guest=True,
        email_verified=False,
        privacy_consent_at=datetime.now(timezone.utc),
    )
    db.session.add(user)
    db.session.commit()

    profile = get_or_create_primary_profile(user)
    csrf_token = login_user_session(user)
    log_security_event(user.id, "login")

    return jsonify(
        {
            "authenticated": True,
            "user": user.to_dict(),
            "profile": profile.to_dict(),
            "csrf_token": csrf_token,
            **_auth_meta(),
        }
    ), 201


@auth_bp.post("/register")
@limiter.limit("15 per hour")
def register():
    data = request.get_json(silent=True) or {}
    try:
        display_name = clean_str(data.get("display_name"), "display_name", max_len=120, required=True)
        raw_email = clean_str(
            data.get("username_or_email"), "username_or_email", max_len=180, required=True
        )
        password = clean_str(data.get("password"), "password", max_len=128, required=True)
        lang = clean_enum(data.get("preferred_language"), "preferred_language", {"en", "hi"}, default="en")
        consent = clean_bool(data.get("consent_accepted"), "consent_accepted", default=False)
        upgrade_guest = clean_bool(data.get("upgrade_guest"), "upgrade_guest", default=False)
    except ValidationError as err:
        return jsonify({"error": str(err)}), 400

    if not consent:
        return jsonify({"error": "Privacy consent is required to register."}), 400

    check_mx = bool(current_app.config.get("EMAIL_CHECK_MX", True))
    email_check = validate_email_address(raw_email, check_mx=check_mx)
    if not email_check.valid:
        return _email_error_response(email_check, lang=lang, status=400)
    username_or_email = email_check.normalized_email

    if len(password) < 8:
        msg = (
            "पासवर्ड कम से कम 8 अक्षरों का होना चाहिए।"
            if lang == "hi"
            else "Password must be at least 8 characters long."
        )
        return jsonify({"error": msg, "field": "password"}), 400

    redaction = redact_sensitive_text(display_name)
    if redaction.redacted:
        display_name = redaction.cleaned_text

    existing = User.query.filter_by(username_or_email=username_or_email).first()
    current_user = get_current_user()
    raw_token, token_hash, expires_at = generate_verification_token(expiry_hours=24)

    if upgrade_guest and current_user and current_user.is_guest:
        if existing and existing.id != current_user.id:
            dup_msg = (
                "यह ईमेल पहले से पंजीकृत है। कृपया लॉग इन करें।"
                if lang == "hi"
                else "This email is already registered. Please sign in instead."
            )
            return jsonify({"error": dup_msg, "field": "email"}), 409
        current_user.display_name = display_name
        current_user.username_or_email = username_or_email
        current_user.password_hash = hash_password(password)
        current_user.preferred_language = lang
        current_user.is_guest = False
        current_user.email_verified = False
        current_user.email_verified_at = None
        current_user.email_verify_token_hash = token_hash
        current_user.email_verify_expires_at = expires_at
        if not current_user.privacy_consent_at:
            current_user.privacy_consent_at = datetime.now(timezone.utc)
        db.session.commit()
        user = current_user
    else:
        if existing:
            dup_msg = (
                "यह ईमेल पहले से पंजीकृत है। कृपया लॉग इन करें।"
                if lang == "hi"
                else "This email is already registered. Please sign in instead."
            )
            return jsonify({"error": dup_msg, "field": "email"}), 409
        user = User(
            display_name=display_name,
            username_or_email=username_or_email,
            password_hash=hash_password(password),
            preferred_language=lang,
            is_guest=False,
            email_verified=False,
            email_verified_at=None,
            email_verify_token_hash=token_hash,
            email_verify_expires_at=expires_at,
            privacy_consent_at=datetime.now(timezone.utc),
        )
        db.session.add(user)
        db.session.commit()

    # Never falsely mark email as verified. Send real verification link only if SMTP is configured.
    send_result = send_verification_email(username_or_email, display_name, raw_token, lang=lang)
    email_status = send_result["status"]
    if email_status == "sent":
        user.email_verify_sent_at = datetime.now(timezone.utc)
        db.session.commit()

    profile = get_or_create_primary_profile(user)
    csrf_token = login_user_session(user)
    log_security_event(user.id, "login")

    return jsonify(
        {
            "authenticated": True,
            "user": user.to_dict(),
            "profile": profile.to_dict(),
            "csrf_token": csrf_token,
            "email_verified": False,
            "verification_sent": send_result["sent"],
            "verification_email_status": email_status,
            "verification_notice": _verification_notice(email_status, lang),
            **_auth_meta(),
        }
    ), 201


@auth_bp.post("/login")
@limiter.limit("12 per minute")
def login():
    data = request.get_json(silent=True) or {}
    try:
        raw_email = clean_str(
            data.get("username_or_email"), "username_or_email", max_len=180, required=True
        )
        password = clean_str(data.get("password"), "password", max_len=128, required=True)
    except ValidationError as err:
        return jsonify({"error": str(err)}), 400

    email_check = validate_email_address(raw_email, check_mx=False)
    if not email_check.valid:
        return _email_error_response(email_check, lang="en", status=400)
    username_or_email = email_check.normalized_email

    user = User.query.filter_by(username_or_email=username_or_email).first()
    if user is None or not verify_password(user.password_hash, password):
        log_security_event(user.id if user else None, "failed_login")
        return jsonify({"error": "Invalid email or password."}), 401

    profile = get_or_create_primary_profile(user)
    csrf_token = login_user_session(user)
    log_security_event(user.id, "login")

    return jsonify(
        {
            "authenticated": True,
            "user": user.to_dict(),
            "profile": profile.to_dict(),
            "csrf_token": csrf_token,
            **_auth_meta(),
        }
    )


@auth_bp.route("/verify-email", methods=["GET", "POST"])
@limiter.limit("20 per hour")
def verify_email():
    if request.method == "GET":
        raw_token = (request.args.get("token") or "").strip()
    else:
        data = request.get_json(silent=True) or {}
        raw_token = (data.get("token") or "").strip()

    if not raw_token or len(raw_token) < 16:
        return (
            jsonify(
                {
                    "verified": False,
                    "status": "invalid",
                    "error": "Invalid or missing verification token.",
                    "error_hi": "सत्यापन टोकन गलत या गायब है।",
                }
            ),
            400,
        )

    token_hash = hash_verification_token(raw_token)
    user = User.query.filter_by(email_verify_token_hash=token_hash).first()
    if user is None or not hmac.compare_digest(token_hash, user.email_verify_token_hash or ""):
        return (
            jsonify(
                {
                    "verified": False,
                    "status": "invalid_or_used",
                    "error": "This verification link is invalid or has already been used.",
                    "error_hi": "यह सत्यापन लिंक गलत है या पहले ही उपयोग किया जा चुका है।",
                }
            ),
            400,
        )

    expires_at = user.email_verify_expires_at
    if expires_at is not None:
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) > expires_at:
            return (
                jsonify(
                    {
                        "verified": False,
                        "status": "expired",
                        "error": "This verification link has expired. Please sign in and request a new one.",
                        "error_hi": "यह सत्यापन लिंक समाप्त हो गया है। कृपया लॉग इन करके नया लिंक मंगाएं।",
                    }
                ),
                400,
            )

    user.email_verified = True
    user.email_verified_at = datetime.now(timezone.utc)
    user.email_verify_token_hash = None
    user.email_verify_expires_at = None
    db.session.commit()

    return jsonify(
        {
            "verified": True,
            "status": "verified",
            "message": "Your email address has been verified successfully.",
            "message_hi": "आपका ईमेल पता सफलतापूर्वक सत्यापित हो गया है।",
            "user": user.to_dict(),
        }
    )


@auth_bp.post("/resend-verification")
@require_auth
@limiter.limit("5 per hour")
def resend_verification():
    user = g.current_user
    lang = user.preferred_language or "en"
    if user.is_guest:
        return jsonify({"sent": False, "error": "Guest accounts do not have an email to verify."}), 400
    if user.email_verified:
        return jsonify(
            {
                "sent": False,
                "already_verified": True,
                "verification_email_status": "already_verified",
                "message": "Email is already verified.",
            }
        )

    if not is_smtp_configured():
        msg = (
            "SMTP कॉन्फ़िगर नहीं है — असली सत्यापन ईमेल चालू करने के लिए .env में SMTP कीज़ जोड़ें।"
            if lang == "hi"
            else "Add SMTP keys in .env to enable real verification emails."
        )
        return (
            jsonify(
                {
                    "sent": False,
                    "smtp_configured": False,
                    "verification_email_status": "not_configured",
                    "message": msg,
                }
            ),
            200,
        )

    remaining = _remaining_cooldown(user.email_verify_sent_at)
    if remaining > 0:
        wait_msg = (
            f"कृपया नया लिंक मंगाने से पहले {remaining} सेकंड प्रतीक्षा करें।"
            if lang == "hi"
            else f"Please wait {remaining} seconds before requesting another verification link."
        )
        return (
            jsonify(
                {
                    "sent": False,
                    "verification_email_status": "cooldown",
                    "retry_after_seconds": remaining,
                    "error": wait_msg,
                }
            ),
            429,
        )

    raw_token, token_hash, expires_at = generate_verification_token(expiry_hours=24)
    user.email_verify_token_hash = token_hash
    user.email_verify_expires_at = expires_at
    user.email_verify_sent_at = datetime.now(timezone.utc)
    db.session.commit()

    send_result = send_verification_email(user.username_or_email, user.display_name, raw_token, lang=lang)
    status = send_result["status"]
    if not send_result["sent"]:
        return (
            jsonify(
                {
                    "sent": False,
                    "smtp_configured": True,
                    "verification_email_status": status,
                    "error": "Failed to send verification email. Please try again later.",
                }
            ),
            502,
        )

    msg = (
        "नया सत्यापन लिंक आपके ईमेल पर भेजा गया है। कृपया इनबॉक्स और स्पैम/प्रमोशन फ़ोल्डर जांचें।"
        if lang == "hi"
        else "A new verification link has been sent. Please check your Inbox and Spam/Promotions folder."
    )
    return jsonify(
        {
            "sent": True,
            "smtp_configured": True,
            "verification_email_status": "sent",
            "retry_after_seconds": RESEND_COOLDOWN_SECONDS,
            "message": msg,
            "user": user.to_dict(),
        }
    )


@auth_bp.post("/logout")
def logout():
    logout_user_session()
    return jsonify({"authenticated": False, "csrf_token": ensure_csrf_token()})


@auth_bp.patch("/preferences")
@require_auth
def update_preferences():
    data = request.get_json(silent=True) or {}
    user = g.current_user
    try:
        if "preferred_language" in data:
            user.preferred_language = clean_enum(data.get("preferred_language"), "preferred_language", {"en", "hi"})
        if "display_name" in data:
            name = clean_str(data.get("display_name"), "display_name", max_len=120, required=True)
            redaction = redact_sensitive_text(name)
            user.display_name = redaction.cleaned_text
            if redaction.redacted:
                log_security_event(user.id, "sensitive_input_redacted")
        if data.get("consent_accepted") is True and not user.privacy_consent_at:
            user.privacy_consent_at = datetime.now(timezone.utc)
    except ValidationError as err:
        return jsonify({"error": str(err)}), 400

    db.session.commit()
    return jsonify({"user": user.to_dict()})

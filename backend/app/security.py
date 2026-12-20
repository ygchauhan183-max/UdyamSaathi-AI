import secrets
from functools import wraps
from flask import abort, current_app, g, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash
from .extensions import db
from .models import BusinessProfile, SecurityAuditLog, User


def hash_password(password: str) -> str:
    return generate_password_hash(password, method="scrypt")


def verify_password(password_hash: str, password: str) -> bool:
    return check_password_hash(password_hash, password)


def ensure_csrf_token() -> str:
    token = session.get("csrf_token")
    if not token:
        token = secrets.token_urlsafe(32)
        session["csrf_token"] = token
    return token


def verify_csrf_request() -> None:
    if not current_app.config.get("CSRF_ENABLED", True):
        return
    if request.method in {"GET", "HEAD", "OPTIONS"}:
        return
    expected = session.get("csrf_token")
    provided = request.headers.get("X-CSRF-Token", "")
    if not expected or not provided or not secrets.compare_digest(expected, provided):
        abort(403, description="Invalid or missing CSRF token.")


def login_user_session(user: User) -> str:
    session.clear()
    session["user_id"] = user.id
    session.permanent = True
    return ensure_csrf_token()


def logout_user_session() -> None:
    session.clear()


def get_current_user() -> User | None:
    user_id = session.get("user_id")
    if not user_id:
        return None
    return db.session.get(User, user_id)


def require_auth(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if user is None:
            return jsonify({"error": "Authentication required."}), 401
        g.current_user = user
        return fn(*args, **kwargs)

    return wrapper


def get_or_create_primary_profile(user: User) -> BusinessProfile:
    profile = (
        BusinessProfile.query.filter_by(user_id=user.id)
        .order_by(BusinessProfile.id.asc())
        .first()
    )
    if profile is None:
        profile = BusinessProfile(
            user_id=user.id,
            business_name="",
            category="micro_retail",
            state_city="",
            budget_inr=0.0,
            skills_summary="",
            target_customers="",
            stage="idea",
            current_step="saathi",
        )
        db.session.add(profile)
        db.session.commit()
    return profile


def get_owned_profile_or_403(user: User, profile_id: int | None = None) -> BusinessProfile:
    if profile_id is None:
        return get_or_create_primary_profile(user)
    profile = db.session.get(BusinessProfile, profile_id)
    if profile is None:
        abort(404, description="Business profile not found.")
    if profile.user_id != user.id:
        abort(403, description="Access denied.")
    return profile


def log_security_event(user_id: int | None, event_type: str) -> None:
    allowed_events = {
        "login",
        "failed_login",
        "export_data",
        "delete_account",
        "sensitive_input_redacted",
    }
    if event_type not in allowed_events:
        return
    entry = SecurityAuditLog(user_id=user_id, event_type=event_type)
    db.session.add(entry)
    db.session.commit()

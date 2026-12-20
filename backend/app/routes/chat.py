from flask import Blueprint, g, jsonify, request
from ..extensions import db, limiter
from ..models import ChatMessage, ChatSession
from ..security import get_owned_profile_or_403, log_security_event, require_auth
from ..services.ai_service import generate_saathi_reply, get_ai_status
from ..services.redaction import redact_sensitive_text
from ..services.validators import ValidationError, clean_enum, clean_non_negative_float, clean_str

chat_bp = Blueprint("chat", __name__, url_prefix="/api/chat")


def _get_or_create_default_session(user_id: int, profile_id: int, lang: str) -> ChatSession:
    chat_session = (
        ChatSession.query.filter_by(user_id=user_id, profile_id=profile_id)
        .order_by(ChatSession.id.asc())
        .first()
    )
    if chat_session is None:
        chat_session = ChatSession(
            user_id=user_id,
            profile_id=profile_id,
            title="Saathi Co-Founder Chat",
            language=lang,
        )
        db.session.add(chat_session)
        db.session.commit()

        welcome_text = (
            "नमस्ते! मैं आपका उद्यमसाथी AI हूँ। अपने व्यवसाय के विचार, शहर, बजट या ग्राहक से जुड़ा कोई भी सवाल पूछें — बोलकर या लिखकर।"
            if lang == "hi"
            else "Namaste! I am UdyamSaathi AI. Share your business idea, town, budget, or customer question — by voice or text."
        )
        db.session.add(
            ChatMessage(
                session_id=chat_session.id,
                role="assistant",
                content_text=welcome_text,
                redacted_sensitive_flag=False,
                uncertainty_flag=False,
            )
        )
        db.session.commit()
    return chat_session


@chat_bp.get("/profile")
@require_auth
def get_profile():
    profile = get_owned_profile_or_403(g.current_user)
    return jsonify({"profile": profile.to_dict()})


@chat_bp.put("/profile")
@require_auth
def update_profile():
    data = request.get_json(silent=True) or {}
    profile = get_owned_profile_or_403(g.current_user, data.get("profile_id"))
    redaction_warnings = []

    def _scrub(val: str) -> str:
        res = redact_sensitive_text(val)
        if res.redacted:
            log_security_event(g.current_user.id, "sensitive_input_redacted")
            redaction_warnings.append(
                res.warning_hi if g.current_user.preferred_language == "hi" else res.warning_en
            )
        return res.cleaned_text

    try:
        if "business_name" in data:
            profile.business_name = _scrub(clean_str(data.get("business_name"), "business_name", max_len=160))
        if "category" in data:
            profile.category = clean_str(data.get("category"), "category", max_len=100) or "micro_retail"
        if "state_city" in data:
            profile.state_city = _scrub(clean_str(data.get("state_city"), "state_city", max_len=140))
        if "budget_inr" in data:
            profile.budget_inr = clean_non_negative_float(data.get("budget_inr"), "budget_inr", default=0.0)
        if "skills_summary" in data:
            profile.skills_summary = _scrub(clean_str(data.get("skills_summary"), "skills_summary", max_len=600))
        if "target_customers" in data:
            profile.target_customers = _scrub(
                clean_str(data.get("target_customers"), "target_customers", max_len=600)
            )
        if "stage" in data:
            profile.stage = clean_enum(
                data.get("stage"), "stage", {"idea", "validating", "launching", "running"}, default="idea"
            )
        if "current_step" in data:
            profile.current_step = clean_enum(
                data.get("current_step"),
                "current_step",
                {"saathi", "validate", "plan", "schemes", "run"},
                default="saathi",
            )
    except ValidationError as err:
        return jsonify({"error": str(err)}), 400

    db.session.commit()
    return jsonify(
        {
            "profile": profile.to_dict(),
            "redaction_warning": redaction_warnings[0] if redaction_warnings else None,
        }
    )


@chat_bp.get("/sessions")
@require_auth
def list_sessions():
    profile = get_owned_profile_or_403(g.current_user)
    default_session = _get_or_create_default_session(
        g.current_user.id, profile.id, g.current_user.preferred_language
    )
    sessions = (
        ChatSession.query.filter_by(user_id=g.current_user.id)
        .order_by(ChatSession.updated_at.desc())
        .all()
    )
    messages = (
        ChatMessage.query.filter_by(session_id=default_session.id)
        .order_by(ChatMessage.id.asc())
        .all()
    )
    return jsonify(
        {
            "sessions": [s.to_dict() for s in sessions],
            "active_session": default_session.to_dict(),
            "messages": [m.to_dict() for m in messages],
            "ai_status": get_ai_status(),
        }
    )


@chat_bp.get("/sessions/<int:session_id>/messages")
@require_auth
def get_messages(session_id: int):
    chat_session = db.session.get(ChatSession, session_id)
    if chat_session is None:
        return jsonify({"error": "Chat session not found."}), 404
    if chat_session.user_id != g.current_user.id:
        return jsonify({"error": "Access denied."}), 403
    messages = (
        ChatMessage.query.filter_by(session_id=chat_session.id)
        .order_by(ChatMessage.id.asc())
        .all()
    )
    return jsonify({"session": chat_session.to_dict(), "messages": [m.to_dict() for m in messages]})


@chat_bp.post("/message")
@require_auth
@limiter.limit("40 per hour")
def send_message():
    data = request.get_json(silent=True) or {}
    try:
        raw_text = clean_str(data.get("message"), "message", max_len=1500, required=True)
        lang = clean_enum(
            data.get("language"),
            "language",
            {"en", "hi"},
            default=g.current_user.preferred_language or "en",
        )
    except ValidationError as err:
        return jsonify({"error": str(err)}), 400

    profile = get_owned_profile_or_403(g.current_user, data.get("profile_id"))
    session_id = data.get("session_id")
    if session_id is not None:
        chat_session = db.session.get(ChatSession, session_id)
        if chat_session is None:
            return jsonify({"error": "Chat session not found."}), 404
        if chat_session.user_id != g.current_user.id:
            return jsonify({"error": "Access denied."}), 403
    else:
        chat_session = _get_or_create_default_session(g.current_user.id, profile.id, lang)

    # Pre-DB and Pre-AI sensitive input redaction
    redaction = redact_sensitive_text(raw_text)
    if redaction.redacted:
        log_security_event(g.current_user.id, "sensitive_input_redacted")

    user_msg = ChatMessage(
        session_id=chat_session.id,
        role="user",
        content_text=redaction.cleaned_text,
        redacted_sensitive_flag=redaction.redacted,
        uncertainty_flag=False,
    )
    db.session.add(user_msg)
    db.session.flush()

    recent = (
        ChatMessage.query.filter_by(session_id=chat_session.id)
        .order_by(ChatMessage.id.asc())
        .all()
    )
    history = [m.to_dict() for m in recent[-8:]]

    ai_result = generate_saathi_reply(redaction.cleaned_text, profile.to_dict(), history, lang)
    assistant_msg = ChatMessage(
        session_id=chat_session.id,
        role="assistant",
        content_text=ai_result["text"],
        redacted_sensitive_flag=False,
        uncertainty_flag=bool(ai_result["uncertainty_flag"]),
    )
    db.session.add(assistant_msg)
    chat_session.language = lang
    db.session.commit()

    warning = None
    if redaction.redacted:
        warning = redaction.warning_hi if lang == "hi" else redaction.warning_en

    return jsonify(
        {
            "session": chat_session.to_dict(),
            "user_message": user_msg.to_dict(),
            "assistant_message": assistant_msg.to_dict(),
            "redacted": redaction.redacted,
            "redaction_warning": warning,
            "ai_mode": ai_result["ai_mode"],
        }
    ), 201

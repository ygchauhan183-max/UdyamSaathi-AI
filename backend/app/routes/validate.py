from flask import Blueprint, g, jsonify, request
from ..extensions import db, limiter
from ..models import ValidationItem
from ..security import get_owned_profile_or_403, log_security_event, require_auth
from ..services.ai_service import generate_validation_suggestions
from ..services.bilingual_defaults import DEFAULT_VALIDATION_SEEDS
from ..services.calculator import compute_validation_confidence
from ..services.redaction import redact_sensitive_text
from ..services.validators import ValidationError, clean_bool, clean_enum, clean_str

validate_bp = Blueprint("validate", __name__, url_prefix="/api/validate")


def _ensure_default_validation_items(profile_id: int, lang: str) -> list[ValidationItem]:
    items = (
        ValidationItem.query.filter_by(profile_id=profile_id)
        .order_by(ValidationItem.id.asc())
        .all()
    )
    if not items:
        for seed in DEFAULT_VALIDATION_SEEDS:
            db.session.add(
                ValidationItem(
                    profile_id=profile_id,
                    question_key=seed["question_key"],
                    question_text=seed["question_text_hi"] if lang == "hi" else seed["question_text_en"],
                    question_text_en=seed["question_text_en"],
                    question_text_hi=seed["question_text_hi"],
                    customer_response="",
                    is_completed=False,
                    item_type=seed["item_type"],
                )
            )
        db.session.commit()
        items = (
            ValidationItem.query.filter_by(profile_id=profile_id)
            .order_by(ValidationItem.id.asc())
            .all()
        )
    return items


@validate_bp.get("/items")
@require_auth
def get_items():
    profile = get_owned_profile_or_403(g.current_user)
    items = _ensure_default_validation_items(profile.id, g.current_user.preferred_language)
    confidence = compute_validation_confidence(items)
    return jsonify(
        {
            "items": [i.to_dict() for i in items],
            "confidence": confidence,
        }
    )


@validate_bp.post("/items")
@require_auth
def create_item():
    data = request.get_json(silent=True) or {}
    profile = get_owned_profile_or_403(g.current_user, data.get("profile_id"))
    try:
        question_text = clean_str(data.get("question_text"), "question_text", max_len=500, required=True)
        customer_response = clean_str(data.get("customer_response"), "customer_response", max_len=800)
        item_type = clean_enum(data.get("item_type"), "item_type", {"interview", "risk", "assumption"}, default="interview")
        is_completed = clean_bool(data.get("is_completed"), "is_completed", default=False)
    except ValidationError as err:
        return jsonify({"error": str(err)}), 400

    red_q = redact_sensitive_text(question_text)
    red_r = redact_sensitive_text(customer_response)
    if red_q.redacted or red_r.redacted:
        log_security_event(g.current_user.id, "sensitive_input_redacted")

    item = ValidationItem(
        profile_id=profile.id,
        question_text=red_q.cleaned_text,
        customer_response=red_r.cleaned_text,
        item_type=item_type,
        is_completed=is_completed,
    )
    db.session.add(item)
    db.session.commit()

    all_items = ValidationItem.query.filter_by(profile_id=profile.id).order_by(ValidationItem.id.asc()).all()
    return jsonify(
        {
            "item": item.to_dict(),
            "confidence": compute_validation_confidence(all_items),
            "redacted": red_q.redacted or red_r.redacted,
        }
    ), 201


@validate_bp.patch("/items/<int:item_id>")
@require_auth
def update_item(item_id: int):
    item = db.session.get(ValidationItem, item_id)
    if item is None:
        return jsonify({"error": "Validation item not found."}), 404
    profile = get_owned_profile_or_403(g.current_user, item.profile_id)

    data = request.get_json(silent=True) or {}
    redacted = False
    try:
        if "question_text" in data:
            q = clean_str(data.get("question_text"), "question_text", max_len=500, required=True)
            res = redact_sensitive_text(q)
            item.question_text = res.cleaned_text
            # Editing a question marks it as custom so user text is preserved verbatim
            item.question_key = None
            item.question_text_en = None
            item.question_text_hi = None
            redacted = redacted or res.redacted
        if "customer_response" in data:
            r = clean_str(data.get("customer_response"), "customer_response", max_len=800)
            res = redact_sensitive_text(r)
            item.customer_response = res.cleaned_text
            redacted = redacted or res.redacted
        if "is_completed" in data:
            item.is_completed = clean_bool(data.get("is_completed"), "is_completed")
        if "item_type" in data:
            item.item_type = clean_enum(data.get("item_type"), "item_type", {"interview", "risk", "assumption"})
    except ValidationError as err:
        return jsonify({"error": str(err)}), 400

    if redacted:
        log_security_event(g.current_user.id, "sensitive_input_redacted")

    db.session.commit()
    all_items = ValidationItem.query.filter_by(profile_id=profile.id).order_by(ValidationItem.id.asc()).all()
    return jsonify(
        {
            "item": item.to_dict(),
            "confidence": compute_validation_confidence(all_items),
            "redacted": redacted,
        }
    )


@validate_bp.delete("/items/<int:item_id>")
@require_auth
def delete_item(item_id: int):
    item = db.session.get(ValidationItem, item_id)
    if item is None:
        return jsonify({"error": "Validation item not found."}), 404
    profile = get_owned_profile_or_403(g.current_user, item.profile_id)
    db.session.delete(item)
    db.session.commit()
    all_items = ValidationItem.query.filter_by(profile_id=profile.id).order_by(ValidationItem.id.asc()).all()
    return jsonify({"deleted": True, "confidence": compute_validation_confidence(all_items)})


@validate_bp.post("/suggest")
@require_auth
@limiter.limit("25 per hour")
def suggest_tests():
    data = request.get_json(silent=True) or {}
    profile = get_owned_profile_or_403(g.current_user, data.get("profile_id"))
    try:
        lang = clean_enum(
            data.get("language"),
            "language",
            {"en", "hi"},
            default=g.current_user.preferred_language or "en",
        )
    except ValidationError as err:
        return jsonify({"error": str(err)}), 400

    suggestion = generate_validation_suggestions(profile.to_dict(), lang)
    return jsonify(suggestion)

import json
from flask import Blueprint, g, jsonify, request
from ..extensions import db, limiter
from ..models import CSCCenter, Scheme, SchemeUserProgress
from ..security import get_owned_profile_or_403, log_security_event, require_auth
from ..services.ai_service import generate_scheme_helper
from ..services.redaction import redact_sensitive_text
from ..services.validators import ValidationError, clean_bool, clean_enum, clean_str

schemes_bp = Blueprint("schemes", __name__, url_prefix="/api/schemes")


@schemes_bp.get("")
@require_auth
def list_schemes_and_csc():
    state_filter = request.args.get("state", "").strip().lower()
    category_filter = request.args.get("category", "").strip().lower()
    funding_filter = request.args.get("funding_type", "").strip().lower()
    query_text = request.args.get("q", "").strip().lower()

    schemes = Scheme.query.order_by(Scheme.id.asc()).all()
    filtered_schemes = []
    for scheme in schemes:
        if state_filter and state_filter != "all":
            scope = scheme.state_scope.lower()
            if "all india" not in scope and state_filter not in scope:
                continue
        if category_filter and category_filter != "all" and scheme.category.lower() != category_filter:
            continue
        if funding_filter and funding_filter != "all" and scheme.funding_type.lower() != funding_filter:
            continue
        if query_text:
            blob = f"{scheme.title_en} {scheme.title_hi} {scheme.eligibility_summary_en} {scheme.eligibility_summary_hi}".lower()
            if query_text not in blob:
                continue
        filtered_schemes.append(scheme.to_dict())

    csc_centers = CSCCenter.query.order_by(CSCCenter.id.asc()).all()
    filtered_csc = []
    for center in csc_centers:
        if state_filter and state_filter != "all" and state_filter not in center.state.lower():
            continue
        if query_text:
            blob = f"{center.name} {center.state} {center.district_city} {center.services_summary}".lower()
            if query_text not in blob:
                continue
        filtered_csc.append(center.to_dict())

    progress_rows = SchemeUserProgress.query.filter_by(user_id=g.current_user.id).all()
    progress_map = {str(p.scheme_id): p.to_dict() for p in progress_rows}

    return jsonify(
        {
            "schemes": filtered_schemes,
            "csc_centers": filtered_csc,
            "user_progress": progress_map,
            "live_gov_api_available": False,
            "snapshot_notice_en": (
                "Live government portal API is not connected in this app. Schemes and CSC entries below are "
                "verified snapshot examples — always confirm current eligibility & deadlines on the official portal."
            ),
            "snapshot_notice_hi": (
                "इस ऐप में लाइव सरकारी पोर्टल API जुड़ा नहीं है। नीचे दी गई योजनाएं और CSC केंद्र "
                "स्नैपशॉट उदाहरण हैं — आवेदन से पहले आधिकारिक पोर्टल पर पात्रता व अंतिम तिथि अवश्य जांचें।"
            ),
        }
    )


@schemes_bp.get("/<int:scheme_id>")
@require_auth
def get_scheme_detail(scheme_id: int):
    scheme = db.session.get(Scheme, scheme_id)
    if scheme is None:
        return jsonify({"error": "Scheme not found."}), 404
    progress = SchemeUserProgress.query.filter_by(
        user_id=g.current_user.id, scheme_id=scheme.id
    ).first()
    return jsonify(
        {
            "scheme": scheme.to_dict(),
            "progress": progress.to_dict() if progress else None,
        }
    )


@schemes_bp.put("/<int:scheme_id>/progress")
@require_auth
def save_scheme_progress(scheme_id: int):
    scheme = db.session.get(Scheme, scheme_id)
    if scheme is None:
        return jsonify({"error": "Scheme not found."}), 404

    data = request.get_json(silent=True) or {}
    progress = SchemeUserProgress.query.filter_by(
        user_id=g.current_user.id, scheme_id=scheme.id
    ).first()
    if progress is None:
        progress = SchemeUserProgress(user_id=g.current_user.id, scheme_id=scheme.id)
        db.session.add(progress)

    redacted_any = False

    def _scrub_dict(obj: dict) -> dict:
        nonlocal redacted_any
        cleaned = {}
        for k, v in obj.items():
            key = str(k)[:80]
            if isinstance(v, str):
                res = redact_sensitive_text(v[:1200])
                if res.redacted:
                    redacted_any = True
                cleaned[key] = res.cleaned_text
            elif isinstance(v, (bool, int, float)) or v is None:
                cleaned[key] = v
            else:
                cleaned[key] = str(v)[:400]
        return cleaned

    try:
        if "quiz_answers" in data:
            qa = data.get("quiz_answers")
            if not isinstance(qa, dict):
                raise ValidationError("quiz_answers must be an object.")
            progress.quiz_answers_json = json.dumps(_scrub_dict(qa), ensure_ascii=False)
        if "checklist_state" in data:
            cs = data.get("checklist_state")
            if not isinstance(cs, dict):
                raise ValidationError("checklist_state must be an object.")
            progress.checklist_state_json = json.dumps(_scrub_dict(cs), ensure_ascii=False)
        if "draft_answers" in data:
            da = data.get("draft_answers")
            if not isinstance(da, dict):
                raise ValidationError("draft_answers must be an object.")
            progress.draft_answers_json = json.dumps(_scrub_dict(da), ensure_ascii=False)
        if "user_approved" in data:
            progress.user_approved = clean_bool(data.get("user_approved"), "user_approved")
    except ValidationError as err:
        return jsonify({"error": str(err)}), 400

    if redacted_any:
        log_security_event(g.current_user.id, "sensitive_input_redacted")

    db.session.commit()
    return jsonify({"progress": progress.to_dict(), "redacted": redacted_any})


@schemes_bp.post("/<int:scheme_id>/ai-help")
@require_auth
@limiter.limit("30 per hour")
def scheme_ai_help(scheme_id: int):
    scheme = db.session.get(Scheme, scheme_id)
    if scheme is None:
        return jsonify({"error": "Scheme not found."}), 404

    data = request.get_json(silent=True) or {}
    profile = get_owned_profile_or_403(g.current_user)
    try:
        mode = clean_enum(data.get("mode"), "mode", {"explain", "draft_answer"}, default="explain")
        lang = clean_enum(
            data.get("language"),
            "language",
            {"en", "hi"},
            default=g.current_user.preferred_language or "en",
        )
        question = clean_str(data.get("question"), "question", max_len=600, default="")
    except ValidationError as err:
        return jsonify({"error": str(err)}), 400

    redaction = redact_sensitive_text(question)
    if redaction.redacted:
        log_security_event(g.current_user.id, "sensitive_input_redacted")

    result = generate_scheme_helper(scheme.to_dict(), mode, redaction.cleaned_text, profile.to_dict(), lang)
    warning = None
    if redaction.redacted:
        warning = redaction.warning_hi if lang == "hi" else redaction.warning_en

    return jsonify(
        {
            "text": result["text"],
            "ai_mode": result["ai_mode"],
            "uncertainty_flag": result["uncertainty_flag"],
            "redacted": redaction.redacted,
            "redaction_warning": warning,
        }
    )

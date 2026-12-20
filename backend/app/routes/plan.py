import json
from datetime import datetime, timezone
from flask import Blueprint, g, jsonify, request
from ..extensions import db, limiter
from ..models import BusinessPlan, CalculatorSnapshot
from ..security import get_owned_profile_or_403, log_security_event, require_auth
from ..services.ai_service import generate_plan_draft
from ..services.bilingual_defaults import normalize_checklist_entry, strip_markdown_noise
from ..services.calculator import compute_unit_economics
from ..services.redaction import redact_sensitive_text
from ..services.validators import (
    ValidationError,
    clean_bool,
    clean_enum,
    clean_non_negative_float,
    clean_str,
)

plan_bp = Blueprint("plan", __name__, url_prefix="/api/plan")


def _get_or_create_plan(profile_id: int) -> BusinessPlan:
    plan = (
        BusinessPlan.query.filter_by(profile_id=profile_id)
        .order_by(BusinessPlan.id.asc())
        .first()
    )
    if plan is None:
        plan = BusinessPlan(
            profile_id=profile_id,
            summary_text="",
            pitch_text="",
            action_checklist_json="[]",
            budget_notes="",
            user_approved=False,
            approved_at=None,
        )
        db.session.add(plan)
        db.session.commit()
    return plan


@plan_bp.get("")
@require_auth
def get_plan():
    profile = get_owned_profile_or_403(g.current_user)
    plan = _get_or_create_plan(profile.id)
    snapshots = (
        CalculatorSnapshot.query.filter_by(profile_id=profile.id)
        .order_by(CalculatorSnapshot.id.desc())
        .limit(10)
        .all()
    )
    return jsonify(
        {
            "plan": plan.to_dict(),
            "snapshots": [s.to_dict() for s in snapshots],
            "latest_snapshot": snapshots[0].to_dict() if snapshots else None,
        }
    )


@plan_bp.put("")
@require_auth
def update_plan():
    data = request.get_json(silent=True) or {}
    profile = get_owned_profile_or_403(g.current_user, data.get("profile_id"))
    plan = _get_or_create_plan(profile.id)
    redacted_any = False

    def _scrub(val: str) -> str:
        nonlocal redacted_any
        res = redact_sensitive_text(val)
        if res.redacted:
            redacted_any = True
        return res.cleaned_text

    try:
        if "summary_text" in data:
            plan.summary_text = strip_markdown_noise(
                _scrub(clean_str(data.get("summary_text"), "summary_text", max_len=2000))
            )
        if "pitch_text" in data:
            plan.pitch_text = strip_markdown_noise(
                _scrub(clean_str(data.get("pitch_text"), "pitch_text", max_len=1000))
            )
        if "budget_notes" in data:
            plan.budget_notes = strip_markdown_noise(
                _scrub(clean_str(data.get("budget_notes"), "budget_notes", max_len=1200))
            )
        if "action_checklist" in data:
            raw_list = data.get("action_checklist")
            if not isinstance(raw_list, list) or len(raw_list) > 30:
                raise ValidationError("action_checklist must be a list of at most 30 items.")
            cleaned_items = []
            for entry in raw_list:
                if isinstance(entry, str):
                    txt = _scrub(clean_str(entry, "checklist item", max_len=240))
                    cleaned_items.append(normalize_checklist_entry({"text": txt, "done": False}))
                elif isinstance(entry, dict):
                    raw_txt = entry.get("text") or entry.get("text_en") or entry.get("text_hi") or ""
                    txt = _scrub(clean_str(raw_txt, "checklist text", max_len=240, required=True))
                    done = clean_bool(entry.get("done"), "done", default=False)
                    item_dict = {
                        "text": txt,
                        "done": done,
                    }
                    if entry.get("item_key"):
                        item_dict["item_key"] = clean_str(entry.get("item_key"), "item_key", max_len=64)
                    if entry.get("text_en"):
                        item_dict["text_en"] = _scrub(clean_str(entry.get("text_en"), "text_en", max_len=240))
                    if entry.get("text_hi"):
                        item_dict["text_hi"] = _scrub(clean_str(entry.get("text_hi"), "text_hi", max_len=240))
                    cleaned_items.append(normalize_checklist_entry(item_dict))
                else:
                    raise ValidationError("Invalid checklist item format.")
            plan.action_checklist_json = json.dumps(cleaned_items, ensure_ascii=False)
        if "user_approved" in data:
            approved = clean_bool(data.get("user_approved"), "user_approved")
            plan.user_approved = approved
            plan.approved_at = datetime.now(timezone.utc) if approved else None
    except ValidationError as err:
        return jsonify({"error": str(err)}), 400

    if redacted_any:
        log_security_event(g.current_user.id, "sensitive_input_redacted")

    db.session.commit()
    return jsonify({"plan": plan.to_dict(), "redacted": redacted_any})


@plan_bp.post("/draft")
@require_auth
@limiter.limit("20 per hour")
def draft_plan():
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

    draft = generate_plan_draft(profile.to_dict(), lang)
    return jsonify({"draft": draft})


@plan_bp.post("/calculate")
@require_auth
def calculate_unit_economics():
    data = request.get_json(silent=True) or {}
    profile = get_owned_profile_or_403(g.current_user, data.get("profile_id"))
    try:
        fixed_cost = clean_non_negative_float(data.get("fixed_cost"), "fixed_cost")
        variable_cost = clean_non_negative_float(data.get("variable_cost_per_unit"), "variable_cost_per_unit")
        selling_price = clean_non_negative_float(data.get("selling_price"), "selling_price")
        save_snapshot = clean_bool(data.get("save_snapshot"), "save_snapshot", default=True)
    except ValidationError as err:
        return jsonify({"error": str(err)}), 400

    result = compute_unit_economics(fixed_cost, variable_cost, selling_price)
    snapshot_dict = None
    if save_snapshot:
        snap = CalculatorSnapshot(
            profile_id=profile.id,
            fixed_cost=result["fixed_cost"],
            variable_cost_per_unit=result["variable_cost_per_unit"],
            selling_price=result["selling_price"],
            unit_cost=result["unit_cost"],
            margin_amount=result["margin_amount"],
            margin_percent=result["margin_percent"],
            breakeven_units=result["breakeven_units"],
            breakeven_revenue=result["breakeven_revenue"],
        )
        db.session.add(snap)
        db.session.commit()
        snapshot_dict = snap.to_dict()

    return jsonify({"calculation": result, "snapshot": snapshot_dict}), (201 if save_snapshot else 200)


@plan_bp.get("/snapshots")
@require_auth
def list_snapshots():
    profile = get_owned_profile_or_403(g.current_user)
    snapshots = (
        CalculatorSnapshot.query.filter_by(profile_id=profile.id)
        .order_by(CalculatorSnapshot.id.desc())
        .limit(20)
        .all()
    )
    return jsonify({"snapshots": [s.to_dict() for s in snapshots]})

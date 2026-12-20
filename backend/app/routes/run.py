from datetime import date
from flask import Blueprint, g, jsonify, request
from ..extensions import db, limiter
from ..models import DailyTask, InventoryItem, LedgerEntry
from ..security import get_owned_profile_or_403, log_security_event, require_auth
from ..services.ai_service import generate_whatsapp_draft
from ..services.calculator import compute_ledger_totals
from ..services.redaction import redact_sensitive_text
from ..services.validators import (
    ValidationError,
    clean_bool,
    clean_date,
    clean_enum,
    clean_non_negative_float,
    clean_str,
)

run_bp = Blueprint("run", __name__, url_prefix="/api/run")


@run_bp.get("/summary")
@require_auth
def get_run_summary():
    profile = get_owned_profile_or_403(g.current_user)
    ledger = (
        LedgerEntry.query.filter_by(profile_id=profile.id)
        .order_by(LedgerEntry.entry_date.desc(), LedgerEntry.id.desc())
        .all()
    )
    inventory = (
        InventoryItem.query.filter_by(profile_id=profile.id)
        .order_by(InventoryItem.id.asc())
        .all()
    )
    tasks = (
        DailyTask.query.filter_by(profile_id=profile.id)
        .order_by(DailyTask.is_done.asc(), DailyTask.due_date.asc(), DailyTask.id.desc())
        .all()
    )
    totals = compute_ledger_totals(ledger)
    low_stock_count = sum(1 for item in inventory if item.quantity <= item.reorder_threshold)

    return jsonify(
        {
            "ledger_entries": [e.to_dict() for e in ledger],
            "ledger_totals": totals,
            "inventory_items": [i.to_dict() for i in inventory],
            "low_stock_count": low_stock_count,
            "daily_tasks": [t.to_dict() for t in tasks],
        }
    )


@run_bp.post("/ledger")
@require_auth
def create_ledger_entry():
    data = request.get_json(silent=True) or {}
    profile = get_owned_profile_or_403(g.current_user, data.get("profile_id"))
    try:
        entry_type = clean_enum(data.get("entry_type"), "entry_type", {"income", "expense"})
        title = clean_str(data.get("title"), "title", max_len=180, required=True)
        amount_inr = clean_non_negative_float(data.get("amount_inr"), "amount_inr")
        entry_date = clean_date(data.get("entry_date"), "entry_date", default=date.today())
        notes = clean_str(data.get("notes"), "notes", max_len=500)
    except ValidationError as err:
        return jsonify({"error": str(err)}), 400

    red_t = redact_sensitive_text(title)
    red_n = redact_sensitive_text(notes)
    if red_t.redacted or red_n.redacted:
        log_security_event(g.current_user.id, "sensitive_input_redacted")

    entry = LedgerEntry(
        profile_id=profile.id,
        entry_type=entry_type,
        title=red_t.cleaned_text,
        amount_inr=amount_inr,
        entry_date=entry_date,
        notes=red_n.cleaned_text,
    )
    db.session.add(entry)
    db.session.commit()

    all_entries = LedgerEntry.query.filter_by(profile_id=profile.id).all()
    return jsonify(
        {
            "entry": entry.to_dict(),
            "ledger_totals": compute_ledger_totals(all_entries),
            "redacted": red_t.redacted or red_n.redacted,
        }
    ), 201


@run_bp.delete("/ledger/<int:entry_id>")
@require_auth
def delete_ledger_entry(entry_id: int):
    entry = db.session.get(LedgerEntry, entry_id)
    if entry is None:
        return jsonify({"error": "Ledger entry not found."}), 404
    profile = get_owned_profile_or_403(g.current_user, entry.profile_id)
    db.session.delete(entry)
    db.session.commit()
    all_entries = LedgerEntry.query.filter_by(profile_id=profile.id).all()
    return jsonify({"deleted": True, "ledger_totals": compute_ledger_totals(all_entries)})


@run_bp.post("/inventory")
@require_auth
def create_inventory_item():
    data = request.get_json(silent=True) or {}
    profile = get_owned_profile_or_403(g.current_user, data.get("profile_id"))
    try:
        item_name = clean_str(data.get("item_name"), "item_name", max_len=160, required=True)
        quantity = clean_non_negative_float(data.get("quantity"), "quantity", default=0.0)
        unit = clean_str(data.get("unit"), "unit", max_len=40, default="units") or "units"
        reorder_threshold = clean_non_negative_float(
            data.get("reorder_threshold"), "reorder_threshold", default=5.0
        )
        unit_price_inr = clean_non_negative_float(data.get("unit_price_inr"), "unit_price_inr", default=0.0)
    except ValidationError as err:
        return jsonify({"error": str(err)}), 400

    red_name = redact_sensitive_text(item_name)
    if red_name.redacted:
        log_security_event(g.current_user.id, "sensitive_input_redacted")

    item = InventoryItem(
        profile_id=profile.id,
        item_name=red_name.cleaned_text,
        quantity=quantity,
        unit=unit,
        reorder_threshold=reorder_threshold,
        unit_price_inr=unit_price_inr,
    )
    db.session.add(item)
    db.session.commit()
    return jsonify({"item": item.to_dict()}), 201


@run_bp.patch("/inventory/<int:item_id>")
@require_auth
def update_inventory_item(item_id: int):
    item = db.session.get(InventoryItem, item_id)
    if item is None:
        return jsonify({"error": "Inventory item not found."}), 404
    get_owned_profile_or_403(g.current_user, item.profile_id)
    data = request.get_json(silent=True) or {}

    try:
        if "item_name" in data:
            name = clean_str(data.get("item_name"), "item_name", max_len=160, required=True)
            res = redact_sensitive_text(name)
            item.item_name = res.cleaned_text
            if res.redacted:
                log_security_event(g.current_user.id, "sensitive_input_redacted")
        if "quantity" in data:
            item.quantity = clean_non_negative_float(data.get("quantity"), "quantity")
        if "unit" in data:
            item.unit = clean_str(data.get("unit"), "unit", max_len=40, required=True)
        if "reorder_threshold" in data:
            item.reorder_threshold = clean_non_negative_float(data.get("reorder_threshold"), "reorder_threshold")
        if "unit_price_inr" in data:
            item.unit_price_inr = clean_non_negative_float(data.get("unit_price_inr"), "unit_price_inr")
    except ValidationError as err:
        return jsonify({"error": str(err)}), 400

    db.session.commit()
    return jsonify({"item": item.to_dict()})


@run_bp.delete("/inventory/<int:item_id>")
@require_auth
def delete_inventory_item(item_id: int):
    item = db.session.get(InventoryItem, item_id)
    if item is None:
        return jsonify({"error": "Inventory item not found."}), 404
    get_owned_profile_or_403(g.current_user, item.profile_id)
    db.session.delete(item)
    db.session.commit()
    return jsonify({"deleted": True})


@run_bp.post("/tasks")
@require_auth
def create_daily_task():
    data = request.get_json(silent=True) or {}
    profile = get_owned_profile_or_403(g.current_user, data.get("profile_id"))
    try:
        title = clean_str(data.get("title"), "title", max_len=220, required=True)
        due_date = clean_date(data.get("due_date"), "due_date", default=date.today())
    except ValidationError as err:
        return jsonify({"error": str(err)}), 400

    red_t = redact_sensitive_text(title)
    if red_t.redacted:
        log_security_event(g.current_user.id, "sensitive_input_redacted")

    task = DailyTask(
        profile_id=profile.id,
        title=red_t.cleaned_text,
        due_date=due_date,
        is_done=False,
    )
    db.session.add(task)
    db.session.commit()
    return jsonify({"task": task.to_dict()}), 201


@run_bp.patch("/tasks/<int:task_id>")
@require_auth
def update_daily_task(task_id: int):
    task = db.session.get(DailyTask, task_id)
    if task is None:
        return jsonify({"error": "Task not found."}), 404
    get_owned_profile_or_403(g.current_user, task.profile_id)
    data = request.get_json(silent=True) or {}
    try:
        if "is_done" in data:
            task.is_done = clean_bool(data.get("is_done"), "is_done")
        if "title" in data:
            title = clean_str(data.get("title"), "title", max_len=220, required=True)
            res = redact_sensitive_text(title)
            task.title = res.cleaned_text
            if res.redacted:
                log_security_event(g.current_user.id, "sensitive_input_redacted")
    except ValidationError as err:
        return jsonify({"error": str(err)}), 400

    db.session.commit()
    return jsonify({"task": task.to_dict()})


@run_bp.delete("/tasks/<int:task_id>")
@require_auth
def delete_daily_task(task_id: int):
    task = db.session.get(DailyTask, task_id)
    if task is None:
        return jsonify({"error": "Task not found."}), 404
    get_owned_profile_or_403(g.current_user, task.profile_id)
    db.session.delete(task)
    db.session.commit()
    return jsonify({"deleted": True})


@run_bp.post("/whatsapp-draft")
@require_auth
@limiter.limit("30 per hour")
def create_whatsapp_draft():
    data = request.get_json(silent=True) or {}
    profile = get_owned_profile_or_403(g.current_user, data.get("profile_id"))
    try:
        draft_type = clean_enum(
            data.get("draft_type"),
            "draft_type",
            {"customer_message", "product_description"},
            default="customer_message",
        )
        details = clean_str(data.get("details"), "details", max_len=500, default="")
        lang = clean_enum(
            data.get("language"),
            "language",
            {"en", "hi"},
            default=g.current_user.preferred_language or "en",
        )
    except ValidationError as err:
        return jsonify({"error": str(err)}), 400

    redaction = redact_sensitive_text(details)
    if redaction.redacted:
        log_security_event(g.current_user.id, "sensitive_input_redacted")

    result = generate_whatsapp_draft(draft_type, redaction.cleaned_text, profile.to_dict(), lang)
    warning = None
    if redaction.redacted:
        warning = redaction.warning_hi if lang == "hi" else redaction.warning_en

    return jsonify(
        {
            "draft_text": result["draft_text"],
            "ai_mode": result["ai_mode"],
            "redacted": redaction.redacted,
            "redaction_warning": warning,
            "auto_sent": False,
        }
    )

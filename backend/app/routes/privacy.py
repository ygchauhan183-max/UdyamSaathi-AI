from datetime import datetime, timezone
from flask import Blueprint, g, jsonify, request
from ..extensions import db
from ..models import (
    BusinessProfile,
    ChatSession,
    SchemeUserProgress,
)
from ..security import log_security_event, logout_user_session, require_auth
from ..services.calculator import compute_ledger_totals

privacy_bp = Blueprint("privacy", __name__, url_prefix="/api/privacy")


@privacy_bp.get("/export")
@require_auth
def export_my_data():
    user = g.current_user
    profiles = BusinessProfile.query.filter_by(user_id=user.id).all()
    sessions = ChatSession.query.filter_by(user_id=user.id).all()
    scheme_progress = SchemeUserProgress.query.filter_by(user_id=user.id).all()

    exported_profiles = []
    for profile in profiles:
        exported_profiles.append(
            {
                "profile": profile.to_dict(),
                "validation_items": [v.to_dict() for v in profile.validation_items],
                "business_plans": [p.to_dict() for p in profile.business_plans],
                "calculator_snapshots": [c.to_dict() for c in profile.calculator_snapshots],
                "ledger_entries": [l.to_dict() for l in profile.ledger_entries],
                "ledger_totals": compute_ledger_totals(profile.ledger_entries),
                "inventory_items": [i.to_dict() for i in profile.inventory_items],
                "daily_tasks": [t.to_dict() for t in profile.daily_tasks],
            }
        )

    exported_chats = [
        {
            "session": s.to_dict(),
            "messages": [m.to_dict() for m in s.messages],
        }
        for s in sessions
    ]

    exported_scheme_progress = []
    for sp in scheme_progress:
        row = sp.to_dict()
        if sp.scheme is not None:
            row["scheme_title_en"] = sp.scheme.title_en
            row["scheme_title_hi"] = sp.scheme.title_hi
            row["scheme_data_status"] = sp.scheme.data_status
            row["scheme_source_name"] = sp.scheme.source_name
            row["scheme_source_url"] = sp.scheme.source_url
            row["scheme_last_verified_date"] = sp.scheme.last_verified_date.isoformat()
            try:
                import json

                row["scheme_required_docs"] = json.loads(sp.scheme.required_docs_json or "[]")
            except ValueError:
                row["scheme_required_docs"] = []
        exported_scheme_progress.append(row)

    log_security_event(user.id, "export_data")

    return jsonify(
        {
            "exported_at": datetime.now(timezone.utc).isoformat(),
            "app": "UdyamSaathi AI",
            "user": user.to_dict(),
            "profiles": exported_profiles,
            "chat_sessions": exported_chats,
            "scheme_progress": exported_scheme_progress,
        }
    )


@privacy_bp.delete("/account")
@require_auth
def delete_account():
    data = request.get_json(silent=True) or {}
    if data.get("confirm_delete") is not True:
        return jsonify({"error": "Explicit confirm_delete=true is required."}), 400

    user = g.current_user
    # Delete user (ORM cascade="all, delete-orphan" deletes profiles, sessions, messages,
    # validation items, plans, snapshots, ledger, inventory, tasks, and scheme progress).
    # Audit logs have user_id SET NULL so no PII remains.
    db.session.delete(user)
    db.session.commit()

    log_security_event(None, "delete_account")
    logout_user_session()

    return jsonify({"deleted": True})

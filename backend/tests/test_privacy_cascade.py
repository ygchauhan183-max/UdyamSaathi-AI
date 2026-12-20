from app.models import (
    BusinessPlan,
    BusinessProfile,
    CalculatorSnapshot,
    ChatMessage,
    ChatSession,
    DailyTask,
    InventoryItem,
    LedgerEntry,
    SecurityAuditLog,
    User,
    ValidationItem,
)
from tests.conftest import register_and_login


def test_account_deletion_cascades_all_user_records(app, client):
    user, profile, csrf = register_and_login(client, "delete_me@gmail.com")
    user_id = user["id"]
    profile_id = profile["id"]

    # Populate data across tables
    client.post(
        "/api/chat/message",
        json={"message": "Help me start a bakery", "language": "en"},
        headers={"X-CSRF-Token": csrf},
    )
    client.get("/api/validate/items")
    client.put("/api/plan", json={"summary_text": "Local Bakery"}, headers={"X-CSRF-Token": csrf})
    client.post(
        "/api/plan/calculate",
        json={"fixed_cost": 1000, "variable_cost_per_unit": 10, "selling_price": 25},
        headers={"X-CSRF-Token": csrf},
    )
    client.post(
        "/api/run/ledger",
        json={"entry_type": "income", "title": "Cake sale", "amount_inr": 500},
        headers={"X-CSRF-Token": csrf},
    )
    client.post(
        "/api/run/inventory",
        json={"item_name": "Flour", "quantity": 10, "unit": "kg", "reorder_threshold": 2},
        headers={"X-CSRF-Token": csrf},
    )
    client.post(
        "/api/run/tasks",
        json={"title": "Buy packaging boxes"},
        headers={"X-CSRF-Token": csrf},
    )

    # Delete account
    del_res = client.delete(
        "/api/privacy/account",
        json={"confirm_delete": True},
        headers={"X-CSRF-Token": csrf},
    )
    assert del_res.status_code == 200
    assert del_res.get_json()["deleted"] is True

    # Verify zero remaining records for this user/profile
    with app.app_context():
        assert User.query.filter_by(id=user_id).count() == 0
        assert BusinessProfile.query.filter_by(id=profile_id).count() == 0
        assert ChatSession.query.filter_by(user_id=user_id).count() == 0
        assert ChatMessage.query.count() == 0
        assert ValidationItem.query.filter_by(profile_id=profile_id).count() == 0
        assert BusinessPlan.query.filter_by(profile_id=profile_id).count() == 0
        assert CalculatorSnapshot.query.filter_by(profile_id=profile_id).count() == 0
        assert LedgerEntry.query.filter_by(profile_id=profile_id).count() == 0
        assert InventoryItem.query.filter_by(profile_id=profile_id).count() == 0
        assert DailyTask.query.filter_by(profile_id=profile_id).count() == 0
        assert SecurityAuditLog.query.filter_by(event_type="delete_account").count() >= 1

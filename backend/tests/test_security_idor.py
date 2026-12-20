from tests.conftest import register_and_login


def test_idor_isolation_between_users(app):
    client_a = app.test_client()
    client_b = app.test_client()

    _, profile_a, csrf_a = register_and_login(client_a, "user_a@gmail.com")
    _, profile_b, csrf_b = register_and_login(client_b, "user_b@gmail.com")

    # User A creates a ledger entry and updates their plan
    ledger_res = client_a.post(
        "/api/run/ledger",
        json={"entry_type": "income", "title": "User A Secret Sale", "amount_inr": 2500},
        headers={"X-CSRF-Token": csrf_a},
    )
    assert ledger_res.status_code == 201
    entry_a_id = ledger_res.get_json()["entry"]["id"]

    # User B tries to access User A's profile via PUT /api/plan
    plan_attack = client_b.put(
        "/api/plan",
        json={"profile_id": profile_a["id"], "summary_text": "Hacked"},
        headers={"X-CSRF-Token": csrf_b},
    )
    assert plan_attack.status_code in {403, 404}

    # User B tries to delete User A's ledger entry
    ledger_attack = client_b.delete(
        f"/api/run/ledger/{entry_a_id}",
        headers={"X-CSRF-Token": csrf_b},
    )
    assert ledger_attack.status_code in {403, 404}

    # User B's own summary does NOT contain User A's ledger entry
    summary_b = client_b.get("/api/run/summary")
    assert summary_b.status_code == 200
    assert summary_b.get_json()["ledger_entries"] == []
    assert profile_b["id"] != profile_a["id"]


def test_csrf_required_on_mutating_routes(client):
    res = client.post(
        "/api/auth/guest",
        json={"preferred_language": "en", "consent_accepted": True},
    )
    assert res.status_code == 403

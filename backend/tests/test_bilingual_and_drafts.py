from app.services.bilingual_defaults import clean_ai_draft_text, normalize_checklist_entry
from tests.conftest import register_and_login


def test_validation_items_have_bilingual_fields(client):
    register_and_login(client, "bilingual_val@gmail.com")
    res = client.get("/api/validate/items")
    assert res.status_code == 200
    items = res.get_json()["items"]
    assert len(items) == 8
    for item in items:
        assert item["question_key"]
        assert item["question_text_en"]
        assert item["question_text_hi"]
        assert item["question_text_en"] != item["question_text_hi"]


def test_custom_validation_question_preserves_original_text(client):
    _, _, csrf = register_and_login(client, "custom_val@gmail.com")
    add = client.post(
        "/api/validate/items",
        json={"question_text": "My custom customer question", "item_type": "assumption"},
        headers={"X-CSRF-Token": csrf},
    )
    assert add.status_code == 201
    item = add.get_json()["item"]
    assert item["question_text"] == "My custom customer question"
    assert item["question_key"] is None


def test_action_checklist_normalizes_legacy_items_and_cleans_markdown():
    legacy = normalize_checklist_entry("Complete 5 customer interviews in Validate tab")
    assert legacy["item_key"] == "step_interviews"
    assert legacy["text_en"]
    assert legacy["text_hi"]

    custom = normalize_checklist_entry({"text": "Call local jar supplier", "done": True})
    assert custom["text"] == "Call local jar supplier"
    assert custom["done"] is True
    assert "item_key" not in custom

    cleaned, has_flag = clean_ai_draft_text("**Hello** # Title [Unverified / Estimate] *note*", "en")
    assert "**" not in cleaned
    assert "#" not in cleaned
    assert "[Unverified / Estimate]" not in cleaned
    assert has_flag is True


def test_plan_draft_returns_clean_bilingual_checklist(client):
    _, _, csrf = register_and_login(client, "draft_plan@gmail.com")
    res_hi = client.post(
        "/api/plan/draft",
        json={"language": "hi"},
        headers={"X-CSRF-Token": csrf},
    )
    assert res_hi.status_code == 200
    draft_hi = res_hi.get_json()["draft"]
    assert "**" not in draft_hi["summary_text"]
    assert "#" not in draft_hi["summary_text"]
    assert draft_hi["budget_notes"]
    assert draft_hi["unverified_notice"] is True
    assert len(draft_hi["action_checklist"]) == 4
    for step in draft_hi["action_checklist"]:
        assert step["item_key"]
        assert step["text_en"]
        assert step["text_hi"]

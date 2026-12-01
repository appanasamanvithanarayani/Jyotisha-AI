import json
from threading import Thread

import pytest

from jyotisha_ai import assistant, chat_quota, payments, play_billing
from jyotisha_ai.webapp import LocalServer
from tests.test_webapp import request

PHONE = "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8"


@pytest.fixture(autouse=True)
def data_dir(tmp_path, monkeypatch):
    monkeypatch.setenv("JYOTISHA_DATA_DIR", str(tmp_path))
    return tmp_path


def test_three_free_a_day_then_paid_ones_kept_until_used(monkeypatch):
    key = chat_quota.device_key(PHONE)
    assert [chat_quota.take(key)[0] for _ in range(4)] == ["free", "free", "free", None]
    assert chat_quota.grant(key, "order_1")["paid_left"] == 10
    assert chat_quota.grant(key, "order_1")["paid_left"] == 10, "the same payment never counts twice"
    for _ in range(4):
        assert chat_quota.take(key)[0] == "paid"
    monkeypatch.setattr(chat_quota, "today", lambda: "2099-01-01")   # next day: 3 free again, the 6 paid ones stay
    assert chat_quota.status(key) == {"free_left": 3, "paid_left": 6, "per_payment": 10, "free_per_day": 3}


def test_unanswered_question_is_given_back_and_carry_over_is_added_once():
    key = chat_quota.device_key(PHONE)
    kind, _ = chat_quota.take(key)
    assert chat_quota.give_back(key, kind)["free_left"] == 3
    assert chat_quota.status(key, carry_over=6)["paid_left"] == 6
    assert chat_quota.status(key, carry_over=6)["paid_left"] == 6, "only once per phone"
    other = chat_quota.device_key("f" * 36)
    assert chat_quota.status(other, carry_over=500)["paid_left"] == 10, "capped"


def test_phone_id_is_never_stored_in_plain_text(data_dir):
    chat_quota.take(chat_quota.device_key(PHONE))
    assert PHONE not in (data_dir / "chat-quota.json").read_text()
    assert chat_quota.device_key("short") == "" and chat_quota.device_key("short", "visitor") != ""


def test_server_counts_ai_questions_per_phone_when_payments_are_on(monkeypatch):
    monkeypatch.setattr(payments, "enabled", lambda: True)
    monkeypatch.setattr(play_billing, "enabled", lambda: False)
    monkeypatch.setattr(assistant, "ask_status", lambda payload: {"answer": "ok"})
    server = LocalServer(port=0)
    thread = Thread(target=server.serve_forever, daemon=True); thread.start()
    try:
        ask = lambda extra=None: json.loads(request(server, "POST", "/api/ask", json.dumps(
            {"question": "q", "language": "en", "facts": ["x"], "device_id": PHONE, **(extra or {})}), {"Content-Type": "application/json"})[2])
        replies = [ask() for _ in range(4)]
        assert [r.get("answer") for r in replies] == ["ok", "ok", "ok", None]
        assert replies[2]["questions"]["free_left"] == 0 and replies[3]["status"] == "limit"
        assert ask({"paid_access": {"product_id": "palm_detailed"}})["answer"] == "ok", "a question about a bought result"
        chat_quota.grant(chat_quota.device_key(PHONE), "order_x")
        assert ask()["questions"]["paid_left"] == 9
        status = json.loads(request(server, "POST", "/api/chat-quota", json.dumps({"device_id": PHONE}), {"Content-Type": "application/json"})[2])
        assert status["paid_left"] == 9
        monkeypatch.setattr(assistant, "ask_status", lambda payload: {"status": "unavailable"})
        assert ask()["questions"]["paid_left"] == 9, "no answer: the question is not used up"
    finally:
        server.shutdown(); thread.join(timeout=3); server.server_close()

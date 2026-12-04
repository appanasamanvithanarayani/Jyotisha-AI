"""The activity ledger persists useful outcomes without storing identity or payment secrets."""

from jyotisha_ai import activity_ledger as ledger


def test_generated_result_and_private_fields(monkeypatch, tmp_path):
    monkeypatch.setenv("JYOTISHA_DATA_DIR", str(tmp_path))
    device = ledger.device_key("phone-id-1234567890")
    ledger.api_result(device, "/api/palm", {"dob": "2000-01-01"},
                      {"status": "ok", "reading": "A Telugu reading", "photo": "secret-image", "name": "secret-name"}, 200, 125)
    rows = ledger.snapshot(device)["events"]
    assert len(rows) == 1 and rows[0]["result"]["reading"] == "A Telugu reading"
    assert "secret-image" not in str(rows) and "secret-name" not in str(rows)
    assert "2000-01-01" not in str(rows)
    assert (tmp_path / "activity.sqlite3").exists()


def test_verified_payment_uses_created_order_amount(monkeypatch, tmp_path):
    monkeypatch.setenv("JYOTISHA_DATA_DIR", str(tmp_path))
    device = ledger.device_key("phone-id-1234567890")
    ledger.api_result(device, "/api/payment/create-order", {"feature": "monthly_guide"},
                      {"status": "ok", "order_id": "order-private-1", "amount": 7000}, 200, 100)
    ledger.api_result(device, "/api/payment/verify", {"feature": "monthly_guide", "order_id": "order-private-1", "payment_id": "pay-secret"},
                      {"status": "ok"}, 200, 100)
    payment = ledger.snapshot(device)["events"][0]
    assert payment["amount_paise"] == 7000
    assert "pay-secret" not in str(payment) and "order-private-1" not in str(payment)


def test_failure_and_screen_time(monkeypatch, tmp_path):
    monkeypatch.setenv("JYOTISHA_DATA_DIR", str(tmp_path))
    device = ledger.device_key("phone-id-1234567890")
    ledger.api_result(device, "/api/ask", {"question": "private question"},
                      {"status": "error", "error": "provider unavailable"}, 200, 900)
    ledger.client_event(device, {"event": "screen_duration", "screen": "chat", "duration_ms": 125000})
    events = ledger.snapshot(device)["events"]
    assert events[0]["duration_ms"] == 125000
    assert events[1]["status"] == "failed" and events[1]["detail"]["reason"] == "provider unavailable"
    assert "private question" not in str(events)


def test_filters_and_counts_separate_success_from_attempt_and_ad_reward(monkeypatch, tmp_path):
    monkeypatch.setenv("JYOTISHA_DATA_DIR", str(tmp_path))
    device = ledger.device_key("phone-id-1234567890")
    ledger.api_result(device, "/api/birth-chart", {}, {"status": "resolution_unavailable", "message": "place not found"}, 422, 50)
    ledger.api_result(device, "/api/rashiphal", {}, {"status": "ok", "reading": "answer"}, 200, 75)
    ledger.api_result(device, "/api/birth-chart", {}, {"status": "experimental_chart", "chart": {"sun": "test"}}, 200, 75)
    for event in ("requested", "shown", "rewarded"):
        ledger.api_result(device, "/api/ad-event", {"format": "rewarded", "event": event}, {"status": "ok"}, 200, 5)
    snapshot = ledger.snapshot(device)
    assert snapshot["summary"]["generations"] == 2
    assert snapshot["summary"]["failures"] == 1
    assert snapshot["summary"]["ads_shown"] == 1
    assert snapshot["summary"]["ads_rewarded"] == 1
    assert [row["feature"] for row in ledger.snapshot(device, category="failures")["events"]] == ["birth-chart"]
    assert len(ledger.snapshot(device, category="ads")["events"]) == 3


def test_delivered_calendar_and_device_assembled_guide_are_saved(monkeypatch, tmp_path):
    monkeypatch.setenv("JYOTISHA_DATA_DIR", str(tmp_path))
    device = ledger.device_key("phone-id-1234567890")
    days = [{"date": f"2026-12-{n:02d}", "guidance": f"Day {n} remedy"} for n in range(1, 32)]
    ledger.api_result(device, "/api/month-calendar", {"place": "private location"},
                      {"status": "ok", "place": "private location", "days": days}, 200, 140)
    ledger.client_event(device, {"event": "client_result", "screen": "report", "feature": "month_guide",
                                 "result": {"month": "2026-12", "sign": "Leo", "content": "Mantra and day-by-day remedies"}})
    events = ledger.snapshot(device, category="results")["events"]
    assert events[0]["result"]["content"] == "Mantra and day-by-day remedies"
    assert len(events[1]["result"]["days"]) == 31
    assert "private location" not in str(events)


def test_image_fingerprint_without_image_bytes(monkeypatch, tmp_path):
    monkeypatch.setenv("JYOTISHA_DATA_DIR", str(tmp_path))
    device = ledger.device_key("phone-id-1234567890")
    ledger.api_result(device, "/api/palm-lines", {}, {"status": "ok", "image": "data:image/png;base64,secret-photo"}, 200, 500)
    result = ledger.snapshot(device)["events"][0]["result"]
    assert "image" not in result and len(result["image_sha256"]) == 64
    assert "secret-photo" not in str(result)

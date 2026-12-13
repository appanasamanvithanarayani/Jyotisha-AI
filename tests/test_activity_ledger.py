"""The activity ledger persists useful outcomes without storing identity or payment secrets."""

import csv
import io
import sqlite3
import tempfile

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


def test_ai_failure_reason_is_recorded_without_provider_error_text(monkeypatch, tmp_path):
    monkeypatch.setenv("JYOTISHA_DATA_DIR", str(tmp_path))
    device = ledger.device_key("phone-id-1234567890")
    ledger.api_result(device, "/api/palm", {}, {"status": "unavailable", "reading": None}, 200, 900,
                      failure_reason="invalid_ai_output")
    row = ledger.snapshot(device)["events"][0]
    assert row["status"] == "failed" and row["detail"]["reason"] == "invalid_ai_output"


def test_successful_panchang_status_counts_as_delivered(monkeypatch, tmp_path):
    monkeypatch.setenv("JYOTISHA_DATA_DIR", str(tmp_path))
    device = ledger.device_key("phone-id-1234567890")
    ledger.api_result(device, "/api/day-panchang", {}, {"status": "experimental_sunrise_day", "day": {"date": "2026-12-05"}}, 200, 50)
    assert ledger.snapshot(device)["summary"]["generations"] == 1
    assert ledger.overview(device)["features"][0]["successful"] == 1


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


def test_full_snapshot_and_consistent_sqlite_backup(monkeypatch, tmp_path):
    monkeypatch.setenv("JYOTISHA_DATA_DIR", str(tmp_path))
    device = ledger.device_key("phone-id-1234567890")
    for n in range(125):
        ledger.api_result(device, "/api/rashiphal", {"date": f"2026-12-{n % 28 + 1:02d}"},
                          {"status": "ok", "reading": f"Reading {n}"}, 200, 5)
    ledger.client_event(device, {"event": "screen_duration", "screen": "rashi", "duration_ms": 4500})
    summary = ledger.overview(device)
    assert summary["events"] == 126 and summary["devices_count"] == 1
    assert summary["features"][0]["events"] == 125
    assert summary["screens"][0]["seconds"] == 4.5
    assert len(ledger.snapshot(device)["events"]) == 100
    with tempfile.TemporaryDirectory() as folder:
        path = f"{folder}/copy.sqlite3"
        with open(path, "wb") as file:
            file.write(ledger.backup_bytes())
        with sqlite3.connect(path) as db:
            assert db.execute("SELECT COUNT(*) FROM events").fetchone()[0] == 126
            assert db.execute("SELECT result FROM events ORDER BY id DESC LIMIT 1 OFFSET 1").fetchone()[0].find("Reading 124") >= 0
    csv_rows = list(csv.DictReader(io.StringIO(ledger.export_csv_bytes().decode("utf-8-sig"))))
    assert len(csv_rows) == 126 and 'Reading 124' in csv_rows[124]["result_json"]


def test_ad_failure_keeps_admob_reason(monkeypatch, tmp_path):
    monkeypatch.setenv("JYOTISHA_DATA_DIR", str(tmp_path))
    device = ledger.device_key("phone-id-1234567890")
    ledger.api_result(device, "/api/ad-event", {"format": "rewarded", "event": "failed", "code": 3, "message": "No fill."}, {"ok": True}, 200, 5)
    ledger.api_result(device, "/api/ad-event", {"format": "banner", "event": "shown", "code": 3, "message": "ignored"}, {"ok": True}, 200, 5)
    ledger.api_result(device, "/api/ad-event", {"format": "banner", "event": "failed", "code": "3", "message": ""}, {"ok": True}, 200, 5)
    rows = {row["detail"]["format"]: row["detail"] for row in ledger.snapshot(device, category="ads")["events"] if row["detail"]["event"] != "shown"}
    assert rows["rewarded"]["code"] == 3 and rows["rewarded"]["reason"] == "No fill."
    assert "code" not in rows["banner"] and "reason" not in rows["banner"]

"""Durable, admin-only activity timeline. No photos, birth details or payment credentials are stored."""

from __future__ import annotations

import hashlib
import csv
import json
import os
import re
import sqlite3
import threading
import tempfile
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone

from jyotisha_ai import settings_store as store

_lock = threading.RLock()
_last_prune = None
_device_pattern = re.compile(r"[A-Za-z0-9_-]{16,64}\Z")
_private = frozenset({"dob", "tob", "pob", "birth_date", "birth_time", "birth_place", "place", "place_resolution", "city", "name", "full_name", "email",
                       "phone", "address", "image", "photo", "base64", "purchase_token", "signature",
                       "payment_id", "order_id", "device_id", "latitude", "longitude", "coordinates"})
_response_paths = frozenset({"/api/chart", "/api/birth-chart", "/api/chakra-forecast", "/api/ask",
                             "/api/rashiphal", "/api/rashiphal-teasers", "/api/life-guide",
                             "/api/life-guide-text", "/api/moon-sign", "/api/tarot", "/api/palm",
                             "/api/palm-lines", "/api/paid-report", "/api/partner-portrait",
                             "/api/panchang-noon", "/api/panchang-month", "/api/month-calendar",
                             "/api/day-panchang", "/api/nudges", "/api/popup-teasers"})


def device_key(device_id: object, visitor: str = "") -> str:
    value = device_id if isinstance(device_id, str) and _device_pattern.fullmatch(device_id) else visitor
    return hashlib.sha256(("jyotisha-device|" + value).encode()).hexdigest()[:24] if value else ""


def _clean(value, depth=0):
    if depth > 16:
        return "[nested data omitted]"
    if isinstance(value, dict):
        return {str(key)[:60]: _clean(item, depth + 1) for key, item in value.items()
                if str(key).lower() not in _private and not str(key).lower().endswith("_image")}
    if isinstance(value, list):
        return [_clean(item, depth + 1) for item in value[:500]]
    if isinstance(value, str):
        if value.startswith("data:") or len(value) > 64000:
            return "[large content omitted]"
        return value
    return value if value is None or isinstance(value, (bool, int, float)) else str(value)[:200]


def _connection():
    path = store.data_dir() / "activity.sqlite3"
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path, timeout=10)
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass
    connection.execute("PRAGMA journal_mode=WAL")
    connection.execute("PRAGMA busy_timeout=10000")
    connection.execute("""CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, device TEXT NOT NULL,
        event TEXT NOT NULL, feature TEXT NOT NULL DEFAULT '', screen TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT '', duration_ms INTEGER, amount_paise INTEGER,
        detail TEXT NOT NULL DEFAULT '{}', result TEXT NOT NULL DEFAULT '{}')""")
    connection.execute("CREATE INDEX IF NOT EXISTS events_device_at ON events(device, id DESC)")
    connection.execute("CREATE INDEX IF NOT EXISTS events_at ON events(at DESC)")
    connection.execute("""CREATE TABLE IF NOT EXISTS orders (
        reference TEXT PRIMARY KEY, device TEXT NOT NULL, feature TEXT NOT NULL, amount_paise INTEGER NOT NULL,
        created_at TEXT NOT NULL)""")
    return connection


@contextmanager
def _db():
    db = _connection()
    try:
        with db:
            yield db
    finally:
        db.close()


def record(device: str, event: str, *, feature: str = "", screen: str = "", status: str = "",
           duration_ms: int | None = None, amount_paise: int | None = None, detail=None, result=None):
    global _last_prune
    if not device or not re.fullmatch(r"[a-f0-9]{24}", device):
        return
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    clean_detail = json.dumps(_clean(detail or {}), ensure_ascii=False, default=str)
    clean_result = json.dumps(_clean(result or {}), ensure_ascii=False, default=str)
    if len(clean_detail) > 4000:
        clean_detail = json.dumps({"note": "detail exceeded storage limit"})
    if len(clean_result.encode("utf-8")) > 1000000:
        clean_result = json.dumps({"note": "result exceeded storage limit", "bytes": len(clean_result)})
    with _lock, _db() as db:
        db.execute("INSERT INTO events(at,device,event,feature,screen,status,duration_ms,amount_paise,detail,result) VALUES(?,?,?,?,?,?,?,?,?,?)",
                   (now, device, event[:40], feature[:80], screen[:50], status[:60], duration_ms, amount_paise, clean_detail, clean_result))
        today = now[:10]
        if _last_prune != today:
            cutoff = (datetime.now(timezone.utc) - timedelta(days=180)).isoformat(timespec="seconds")
            db.execute("DELETE FROM events WHERE at < ?", (cutoff,))
            db.execute("DELETE FROM orders WHERE created_at < ?", (cutoff,))
            _last_prune = today


def remember_order(order_id: str, device: str, feature: str, amount_paise: int):
    if not order_id or not device or not isinstance(amount_paise, int):
        return
    reference = hashlib.sha256(order_id.encode()).hexdigest()
    with _lock, _db() as db:
        db.execute("INSERT OR IGNORE INTO orders VALUES(?,?,?,?,?)",
                   (reference, device, feature, amount_paise, datetime.now(timezone.utc).isoformat(timespec="seconds")))


def order_amount(order_id: str, device: str, feature: str) -> int | None:
    if not order_id or not device:
        return None
    with _lock, _db() as db:
        row = db.execute("SELECT amount_paise FROM orders WHERE reference=? AND device=? AND feature=?",
                         (hashlib.sha256(order_id.encode()).hexdigest(), device, feature)).fetchone()
        return row[0] if row else None


def api_result(device: str, path: str, payload: object, response: object, http_status: int, duration_ms: int,
               failure_reason: str = ""):
    if not device or not path.startswith("/api/") or path in ("/api/activity", "/api/usage", "/api/install"):
        return
    request = payload if isinstance(payload, dict) else {}
    body = response if isinstance(response, dict) else {}
    status = str(body.get("status") or ("ok" if http_status < 400 else "failed"))[:60]
    if http_status >= 400 or status.lower() in ("error", "invalid", "unavailable", "failed", "failure", "not_palm"):
        status = "failed"
    feature = path.removeprefix("/api/")
    detail = {"http": http_status, "kind": request.get("kind"), "language": request.get("language"),
              "date": request.get("date"), "product": request.get("product_id") or request.get("feature"),
              "context": request.get("context_id"), "reason": body.get("error") or body.get("message") or body.get("detail")
              or ("not_palm_photo" if body.get("status") == "not_palm" else failure_reason if status == "failed" else None)}
    detail = {key: value for key, value in detail.items() if value is not None}
    for key in ("rashi", "sign", "spread", "cards", "month", "year", "mode"):
        if key in request:
            detail[key] = request[key]
    if path == "/api/ad-event":
        detail.update(format=request.get("format"), event=request.get("event"))
        if request.get("event") == "failed":   # AdMob's reason, so the timeline shows why the ad did not load
            if type(request.get("code")) is int and -1 <= request["code"] < 1000:
                detail["code"] = request["code"]
            if isinstance(request.get("message"), str) and request["message"].strip():
                detail["reason"] = request["message"].strip()[:160]
    if path == "/api/ask":
        question = request.get("question")
        detail["question_length"] = len(question) if isinstance(question, str) else 0
    if path in ("/api/payment/verify", "/api/play-purchase/verify"):
        detail["provider"] = "razorpay" if path == "/api/payment/verify" else "google_play"
        detail["reference"] = hashlib.sha256(str(request.get("payment_id") or request.get("purchase_token") or "").encode()).hexdigest()[:16]
        detail["amount_source"] = "order" if path == "/api/payment/verify" else "catalog estimate"
    amount = None
    if path == "/api/payment/create-order" and status == "ok":
        amount = body.get("amount")
        remember_order(str(body.get("order_id", "")), device, str(detail.get("product") or ""), amount)
    elif path == "/api/payment/verify" and status == "ok":
        amount = order_amount(str(request.get("order_id", "")), device, str(detail.get("product") or ""))
    elif path == "/api/play-purchase/verify" and status == "ok":
        from jyotisha_ai import play_billing
        amount = play_billing.PRODUCTS.get(str(detail.get("product")), {}).get("price_rs", 0) * 100
    result = body.copy() if path in _response_paths else {"status": status, "questions": body.get("questions")}
    if path in _response_paths and isinstance(body.get("image"), str) and body["image"].startswith("data:"):
        result["image_sha256"] = hashlib.sha256(body["image"].encode()).hexdigest()
        result["image_encoded_bytes"] = len(body["image"])
    record(device, "api", feature=feature, status=status, duration_ms=duration_ms, amount_paise=amount,
           detail=detail, result=result)


def client_event(device: str, payload: object):
    if not isinstance(payload, dict):
        raise ValueError("event object required")
    event = payload.get("event")
    if event not in ("screen_open", "screen_duration", "popup_shown", "popup_choice", "client_result"):
        raise ValueError("unknown activity event")
    screen = payload.get("screen", "")
    if not isinstance(screen, str) or not re.fullmatch(r"[a-z0-9_-]{0,40}", screen):
        raise ValueError("invalid screen")
    duration = payload.get("duration_ms")
    if duration is not None and (type(duration) is not int or duration < 0 or duration > 86400000):
        raise ValueError("invalid duration")
    detail = {key: str(payload[key])[:300] for key in ("popup", "choice", "message") if isinstance(payload.get(key), str)}
    if event == "client_result":
        feature = payload.get("feature")
        if feature not in ("month_guide", "numerology", "daily_mantra", "weekly_rashiphal", "monthly_rashiphal"):
            raise ValueError("invalid generated feature")
        result = payload.get("result")
        if not isinstance(result, dict) or len(json.dumps(result, ensure_ascii=False, default=str)) > 60000:
            raise ValueError("invalid generated result")
        detail["source"] = "device-reported"
        record(device, event, feature=feature, screen=screen, status="displayed", detail=detail, result=result)
        return
    record(device, event, screen=screen, duration_ms=duration, detail=detail)


_filters = {
    "all": "1=1",
    "results": "event='client_result' OR (event='api' AND feature IN ('birth-chart','palm','palm-lines','tarot','rashiphal','paid-report','partner-portrait','ask','chakra-forecast','month-calendar','day-panchang','life-guide','moon-sign'))",
    "failures": "status='failed'",
    "ads": "feature='ad-event'",
    "popups": "event IN ('popup_shown','popup_choice')",
    "screens": "event IN ('screen_open','screen_duration')",
    "payments": "feature IN ('payment/create-order','payment/verify','play-purchase/verify')",
}


def snapshot(device: str = "", limit: int = 100, category: str = "all") -> dict:
    if device and not re.fullmatch(r"[a-f0-9]{1,24}", device):
        raise ValueError("invalid device filter")
    if category not in _filters:
        raise ValueError("invalid activity filter")
    limit = min(max(limit, 1), 200)
    with _lock, _db() as db:
        criteria = _filters[category] + (" AND device LIKE ?" if device else "")
        args = (device + "%",) if device else ()
        rows = db.execute("SELECT * FROM events WHERE " + criteria + " ORDER BY id DESC LIMIT ?", (*args, limit)).fetchall()
        total = db.execute("SELECT COUNT(*) FROM events").fetchone()[0]
        devices = db.execute("SELECT COUNT(DISTINCT device) FROM events").fetchone()[0]
        where = " WHERE device LIKE ?" if device else ""
        cutoff = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat(timespec="seconds")
        recent_failures = db.execute("SELECT COUNT(*) FROM events WHERE status='failed' AND at>=?"
                                     + (" AND device LIKE ?" if device else ""), (cutoff, *args)).fetchone()[0]
        summary = db.execute("SELECT COUNT(*) FILTER (WHERE (event='client_result' AND status='displayed') OR (event='api' AND status IN ('ok','experimental_chart','experimental_sunrise_day','experimental_sunrise_month','experimental_noon_month') AND feature IN ('birth-chart','palm','tarot','rashiphal','paid-report','partner-portrait','ask','chakra-forecast','day-panchang','month-calendar'))), "
                             "COUNT(*) FILTER (WHERE status='failed'), "
                             "COUNT(*) FILTER (WHERE feature='ad-event' AND json_extract(detail,'$.event')='shown'), "
                             "COUNT(*) FILTER (WHERE feature='ad-event' AND json_extract(detail,'$.event')='rewarded'), "
                             "COALESCE(SUM(amount_paise) FILTER (WHERE feature IN ('payment/verify','play-purchase/verify') AND status='ok'),0) FROM events" + where, args).fetchone()
    keys = ("id", "at", "device", "event", "feature", "screen", "status", "duration_ms", "amount_paise", "detail", "result")
    return {"total": total, "devices": devices, "summary": {**dict(zip(("generations", "failures", "ads_shown", "ads_rewarded", "paid_paise"), summary)), "failures_24h": recent_failures}, "events": [{**dict(zip(keys, row)),
            "detail": json.loads(row[9]), "result": json.loads(row[10])} for row in rows]}


def overview(device: str = "") -> dict:
    """Aggregate the complete retained ledger; timeline limits do not affect these totals."""
    if device and not re.fullmatch(r"[a-f0-9]{1,24}", device):
        raise ValueError("invalid device filter")
    where = " WHERE device LIKE ?" if device else ""
    args = (device + "%",) if device else ()
    with _lock, _db() as db:
        bounds = db.execute("SELECT MIN(at), MAX(at), COUNT(*), COUNT(DISTINCT device) FROM events" + where, args).fetchone()
        features = db.execute("SELECT feature, COUNT(*), SUM(status='failed'), SUM(status IN ('ok','experimental_chart','experimental_sunrise_day','experimental_sunrise_month','experimental_noon_month','displayed')), "
                              "COALESCE(SUM(amount_paise) FILTER (WHERE feature IN ('payment/verify','play-purchase/verify') AND status='ok'),0) "
                              "FROM events" + where + (" AND " if where else " WHERE ") + "feature != '' GROUP BY feature ORDER BY COUNT(*) DESC", args).fetchall()
        screens = db.execute("SELECT screen, SUM(event='screen_open'), ROUND(COALESCE(SUM(duration_ms) FILTER (WHERE event='screen_duration'),0)/1000.0,1) "
                             "FROM events" + where + (" AND " if where else " WHERE ") + "screen != '' GROUP BY screen ORDER BY 2 DESC", args).fetchall()
        ads = db.execute("SELECT json_extract(detail,'$.format'), json_extract(detail,'$.event'), COUNT(*) FROM events" + where
                         + (" AND " if where else " WHERE ") + "feature='ad-event' GROUP BY 1,2 ORDER BY 1,2", args).fetchall()
        popups = db.execute("SELECT json_extract(detail,'$.popup'), event, COALESCE(json_extract(detail,'$.choice'),''), COUNT(*) FROM events" + where
                            + (" AND " if where else " WHERE ") + "event IN ('popup_shown','popup_choice') GROUP BY 1,2,3 ORDER BY 1,2,3", args).fetchall()
        failures = db.execute("SELECT feature, COALESCE(json_extract(detail,'$.reason'),'No reason supplied'), COUNT(*) FROM events" + where
                              + (" AND " if where else " WHERE ") + "status='failed' GROUP BY 1,2 ORDER BY 3 DESC LIMIT 30", args).fetchall()
        devices = db.execute("SELECT device, MAX(at), COUNT(*), SUM(status='failed'), "
                             "COALESCE(SUM(amount_paise) FILTER (WHERE feature IN ('payment/verify','play-purchase/verify') AND status='ok'),0) "
                             "FROM events" + where + " GROUP BY device ORDER BY MAX(id) DESC LIMIT 100", args).fetchall()
    return {"first_at": bounds[0], "last_at": bounds[1], "events": bounds[2], "devices_count": bounds[3],
            "features": [dict(zip(("feature", "events", "failed", "successful", "paid_paise"), row)) for row in features],
            "screens": [dict(zip(("screen", "opens", "seconds"), row)) for row in screens],
            "ads": [dict(zip(("format", "event", "count"), row)) for row in ads],
            "popups": [dict(zip(("popup", "event", "choice", "count"), row)) for row in popups],
            "failures": [dict(zip(("feature", "reason", "count"), row)) for row in failures],
            "recent_devices": [dict(zip(("device", "last_at", "events", "failed", "paid_paise"), row)) for row in devices]}


def backup_bytes() -> bytes:
    """Consistent SQLite snapshot, including all events and hashed payment order records."""
    with _lock, _db() as source, tempfile.NamedTemporaryFile() as file:
        destination = sqlite3.connect(file.name)
        try:
            source.backup(destination)
        finally:
            destination.close()
        file.seek(0)
        return file.read()


def export_csv_bytes() -> bytes:
    """All retained event details and delivered results, without the 100-row UI limit."""
    with _lock, _db() as db, tempfile.TemporaryFile(mode="w+", encoding="utf-8", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(("id", "at_utc", "device", "event", "feature", "screen", "status", "duration_ms", "amount_paise", "detail_json", "result_json"))
        cursor = db.execute("SELECT id,at,device,event,feature,screen,status,duration_ms,amount_paise,detail,result FROM events ORDER BY id")
        for row in cursor:
            writer.writerow(row)
        file.seek(0)
        return ("\ufeff" + file.read()).encode("utf-8")

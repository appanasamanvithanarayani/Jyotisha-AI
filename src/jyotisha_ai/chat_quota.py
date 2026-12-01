"""AI chat questions, counted on the server for each phone.

Each phone sends a random anonymous id (made once on the phone; no name, birth details or account). For that id the
server keeps: how many of today's free questions were used, and how many paid questions are left. Paid questions are
kept until they are used (they never expire at midnight); each verified payment for the questions pack adds 10, once
per payment. The phone only shows what the server says, so the numbers survive app updates and cannot be faked on
the phone.

Stored in one small JSON file in the data folder, keyed by a hash of the id (the id itself is never written).
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import threading
from datetime import datetime, timedelta, timezone

from jyotisha_ai import settings_store as store

FREE_PER_DAY = 3
PER_PAYMENT = 10
PRODUCT_ID = "ai_questions_5"           # the Play / Razorpay product id is kept; it now gives PER_PAYMENT questions
MAX_CARRY_OVER = PER_PAYMENT            # questions left over from when the count lived on the phone (accepted once)
CONTEXT_PER_DAY = 20                    # "Ask AI about this result" questions covered by that result's purchase
DEVICE_ID = re.compile(r"[A-Za-z0-9_-]{16,64}")
IST = timezone(timedelta(hours=5, minutes=30))
_lock = threading.Lock()


def _path():
    return store.data_dir() / "chat-quota.json"


def _read() -> dict:
    try:
        data = json.loads(_path().read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def _write(data: dict) -> None:
    path = _path()
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(data, sort_keys=True), encoding="utf-8")
    try:
        os.chmod(temporary, 0o600)
    except OSError:
        pass
    os.replace(temporary, path)


def today() -> str:
    return datetime.now(IST).date().isoformat()


def device_key(device_id: object, fallback: str = "") -> str:
    """The stored key for a phone: a hash of its anonymous id (or of the visitor cookie / address when it sent none)."""
    raw = device_id if isinstance(device_id, str) and DEVICE_ID.fullmatch(device_id) else (f"fallback|{fallback}" if fallback else "")
    return hashlib.sha256(("chat-device|" + raw).encode()).hexdigest()[:32] if raw else ""


def _record(data: dict, key: str) -> dict:
    row = data.get(key)
    if not isinstance(row, dict):
        row = {}
    if row.get("day") != today():   # a new day: the free ones and the result questions start again; paid ones stay
        row.update(day=today(), free_used=0, context_used=0)
    row.setdefault("credits", 0)
    row.setdefault("grants", [])
    data[key] = row
    return row


def _left(row: dict) -> dict:
    return {"free_left": max(0, FREE_PER_DAY - int(row.get("free_used", 0))), "paid_left": max(0, int(row.get("credits", 0))),
            "per_payment": PER_PAYMENT, "free_per_day": FREE_PER_DAY}


def status(key: str, carry_over: object = None) -> dict:
    """What this phone has left. ``carry_over``: paid questions it still had when the count lived on the phone, added
    once per phone and at most MAX_CARRY_OVER."""
    if not key:
        return _left({})
    with _lock:
        data = _read()
        row = _record(data, key)
        if isinstance(carry_over, int) and not isinstance(carry_over, bool) and carry_over > 0 and not row.get("carried"):
            row["credits"] = int(row["credits"]) + min(carry_over, MAX_CARRY_OVER)
            row["carried"] = True
        elif carry_over is not None:
            row["carried"] = True
        _write(data)
        return _left(row)


def take(key: str, paid_context: bool = False) -> tuple[str | None, dict]:
    """Use one question: a free one today first, then a paid one. ('free'|'paid'|'context', left) or (None, left)."""
    with _lock:
        data = _read()
        row = _record(data, key)
        kind = None
        if paid_context and int(row.get("context_used", 0)) < CONTEXT_PER_DAY:
            row["context_used"] = int(row.get("context_used", 0)) + 1; kind = "context"
        elif int(row["free_used"]) < FREE_PER_DAY:
            row["free_used"] = int(row["free_used"]) + 1; kind = "free"
        elif int(row["credits"]) > 0:
            row["credits"] = int(row["credits"]) - 1; kind = "paid"
        if kind:
            _write(data)
        return kind, _left(row)


def give_back(key: str, kind: str | None) -> dict:
    """The AI could not answer: the question that was taken for it is returned."""
    with _lock:
        data = _read()
        row = _record(data, key)
        if kind == "free":
            row["free_used"] = max(0, int(row["free_used"]) - 1)
        elif kind == "paid":
            row["credits"] = int(row["credits"]) + 1
        elif kind == "context":
            row["context_used"] = max(0, int(row.get("context_used", 0)) - 1)
        _write(data)
        return _left(row)


def grant(key: str, payment_ref: str) -> dict:
    """A verified payment for the questions pack: PER_PAYMENT more, once per payment (``payment_ref`` is the order or
    purchase token; only its hash is kept)."""
    if not key or not payment_ref:
        return _left({})
    ref = hashlib.sha256(("chat-grant|" + payment_ref).encode()).hexdigest()[:24]
    with _lock:
        data = _read()
        row = _record(data, key)
        if ref not in row["grants"]:
            row["grants"] = (row["grants"] + [ref])[-50:]
            row["credits"] = int(row["credits"]) + PER_PAYMENT
            _write(data)
        return _left(row)

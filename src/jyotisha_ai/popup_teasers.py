"""Short AI-written lines for the "see this week's Rashiphal?" pop-up: a few different ones for each Moon sign each day.

One batch per language per day, cached and shared by every user (no personal data), grounded in the same transit facts as
the daily Rashiphal so a line can hint at what the week holds without giving it away. If the AI is off or its lines fail
the checks, the app falls back to its own handwritten lines.
"""

from __future__ import annotations

import json
import re
import threading
import time
from datetime import date, timedelta

from jyotisha_ai import assistant, daily_rashiphal, settings_store as store
from jyotisha_ai.daily_nudges import BANNED, _parse

LINES_PER_SIGN = 3
MIN_CHARS, MAX_CHARS = 25, 180
RETRY_AFTER_FAILURE = 3600.0
MIN_SIGNS = 9          # a few signs may fail the checks; the app uses its own lines for those
SYSTEM = (
    "You write short, irresistible pop-up lines for a Vedic astrology app. Each line invites the reader to open their "
    "weekly Rashiphal, which shows the week's favourable days, the days to take care, and simple remedies that make the week "
    "go well. For each Moon sign write {count} different lines in {language}, each 10 to 22 words: warm, curious and "
    "personal (a question or a teaser addressed to that sign), hinting at the mood of the week from that sign's transit facts "
    "and mentioning lucky days or remedies. Make the {count} lines feel different from each other. Never reveal the actual "
    "prediction, never frighten, and never mention prices, payment, dates, numbers, guarantees, death, illness, accidents or "
    "gemstones. At most one emoji, only at the start. Reply with JSON only."
)
PROMPT = (
    "Return a JSON object whose keys are the sign numbers \"1\" (Aries) to \"12\" (Pisces) and whose values are lists of "
    "{count} lines in {language}.\nTransit facts for each sign this week (house counted from that Moon sign; good = favourable "
    "transit):\n{facts}"
)

_lock = threading.Lock()
_failed: dict = {}
_running: set = set()
LAST_REPORT: dict = {}


def enabled() -> bool:
    return daily_rashiphal.enabled()


def _path(day: date, language: str):
    return store.data_dir() / "popup-teasers" / f"{day.isoformat()}-{language}.json"


def validate(raw: object, report: list | None = None) -> dict | None:
    """Up to LINES_PER_SIGN clean lines per sign; None unless at least MIN_SIGNS signs have one (reasons in ``report``)."""
    report = report if report is not None else []
    if not isinstance(raw, dict):
        report.append("the reply was not a JSON object")
        return None
    teasers = {}
    for sign in range(1, 13):
        lines = raw.get(str(sign))
        if isinstance(lines, str):
            lines = [lines]
        if not isinstance(lines, list):
            report.append(f"sign {sign}: missing")
            continue
        good = []
        for line in lines:
            if not isinstance(line, str):
                continue
            line = " ".join(line.split())
            banned = BANNED.search(re.sub(r"\bCancer\b", "", line))   # the sign's name, not the illness
            if not MIN_CHARS <= len(line) <= MAX_CHARS:
                report.append(f"sign {sign}: length {len(line)}")
            elif banned:
                report.append(f"sign {sign}: banned word {banned.group(0)!r}")
            elif re.search(r"\d|₹|\brs\b|\brupees?\b", line, re.I):
                report.append(f"sign {sign}: has a number or price")
            elif line not in good:
                good.append(line)
        if good:
            teasers[str(sign)] = good[:LINES_PER_SIGN]
        else:
            report.append(f"sign {sign}: no usable line")
    if len(teasers) < MIN_SIGNS:
        report.insert(0, f"only {len(teasers)} of 12 signs usable")
        return None
    return teasers


def generate(day: date, language: str, force: bool = False) -> dict | None:
    key = (day.isoformat(), language)
    with _lock:
        if key in _running or (not force and time.monotonic() - _failed.get(key, -1e9) < RETRY_AFTER_FAILURE):
            return None
        _running.add(key)
    try:
        name = assistant.LANGUAGES[language]
        where = daily_rashiphal.transits(day)
        facts = "\n".join(daily_rashiphal.facts_for(sign, where) for sign in range(1, 13))
        model = store.value("JYOTISHA_NUDGE_MODEL").strip() or None
        text = assistant.complete(SYSTEM.format(count=LINES_PER_SIGN, language=name),
                                  PROMPT.format(count=LINES_PER_SIGN, language=name, facts=facts),
                                  json_output=True, max_tokens=4096, model=model, timeout=45.0)
        report: list = []
        teasers = None
        if text is None:
            report.append(assistant.LAST_ERROR["text"] or "no reply from the AI")
        else:
            parsed = _parse(text)
            teasers = validate(parsed, report) if parsed is not None else None
            if parsed is None:
                report.append(f"the reply was not valid JSON: {text[:120]!r}")
        if teasers is None:
            with _lock:
                _failed[key] = time.monotonic()
                LAST_REPORT[key] = " | ".join(report)[:600] or "unknown"
            return None
        LAST_REPORT.pop(key, None)
        path = _path(day, language)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"date": day.isoformat(), "language": language, "teasers": teasers}, ensure_ascii=False), encoding="utf-8")
        for old in path.parent.glob("*.json"):
            if old.name[:10] < (day - timedelta(days=10)).isoformat():
                old.unlink(missing_ok=True)
        return teasers
    finally:
        with _lock:
            _running.discard(key)


def cached(day: date, language: str) -> dict | None:
    try:
        return json.loads(_path(day, language).read_text(encoding="utf-8"))["teasers"]
    except (OSError, ValueError, KeyError, TypeError):
        return None


def teasers(day: date, language: str) -> dict | None:
    """Today's lines for all 12 signs: from the cache, or written now (the first visitor of the day waits a few seconds)."""
    found = cached(day, language)
    if found is not None or not enabled():
        return found
    return generate(day, language)

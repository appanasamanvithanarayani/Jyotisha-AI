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


def _clean_lines(lines: object, label: str, report: list) -> list[str]:
    """The usable lines (up to LINES_PER_SIGN) from one entry of the AI's reply; reasons for dropped ones go to ``report``."""
    if isinstance(lines, str):
        lines = [lines]
    if not isinstance(lines, list):
        report.append(f"{label}: missing")
        return []
    good: list[str] = []
    for line in lines:
        if not isinstance(line, str):
            continue
        line = " ".join(line.split())
        banned = BANNED.search(re.sub(r"\bCancer\b", "", line))   # the sign's name, not the illness
        if not MIN_CHARS <= len(line) <= MAX_CHARS:
            report.append(f"{label}: length {len(line)}")
        elif banned:
            report.append(f"{label}: banned word {banned.group(0)!r}")
        elif re.search(r"\d|₹|\brs\b|\brupees?\b", line, re.I):
            report.append(f"{label}: has a number or price")
        elif line not in good:
            good.append(line)
    if not good:
        report.append(f"{label}: no usable line")
    return good[:LINES_PER_SIGN]


def validate(raw: object, report: list | None = None) -> dict | None:
    """Up to LINES_PER_SIGN clean lines per sign; None unless at least MIN_SIGNS signs have one (reasons in ``report``)."""
    report = report if report is not None else []
    if not isinstance(raw, dict):
        report.append("the reply was not a JSON object")
        return None
    teasers = {str(sign): good for sign in range(1, 13) if (good := _clean_lines(raw.get(str(sign)), f"sign {sign}", report))}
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


# ---- Lines for add-on pop-ups (not sign-specific): a few per item, per language, per day ----
PRODUCTS = {
    "monthly_complete_guide_free": "FREE complete month guide: daily Panchangam good and careful times, colors, mantras, temple or at-home remedies, and PDF",
    "dosha_remedies": "detailed remedies for the doshas in the reader's own Kundli (Kuja dosha, Sade Sati)",
    "kundli_complete": "a complete personal Kundli report: career, marriage, money and wellbeing from the reader's own chart",
    "ai_questions_5": "seven more questions to the AI astrologer about the reader's own chart",
    "ai_action_plan_7d": "a personalised seven-day action plan built from the AI astrologer's answer",
    "rashiphal_forecast_7d": "this week's Rashiphal for the reader's sign: the best days, the careful days and simple remedies",
    "rashiphal_forecast_month": "this month's Rashiphal for the reader's sign: the best dates, the careful dates and remedies",
    "tarot_detailed": "the deeper meaning of the three tarot cards the reader just drew, with guidance",
    "palm_detailed": "a detailed palm reading of the reader's heart, head, life and fate lines",
    "sign_match_full": "the full compatibility explanation for two Moon signs",
    "partner_portrait": "an artistic illustration of the reader's ideal partner from their seventh house and Venus",
    "kundli_match_full": "the full Kundli matching report with all eight kootas explained",
}
MIN_PRODUCTS = 7
PRODUCT_SYSTEM = (
    "You write short, inviting pop-up lines for a Vedic astrology app. Each line invites the reader to explore the named "
    "feature. The monthly_complete_guide_free item is free: clearly say it is free, and mention the monthly Panchangam or "
    "daily good times, mantras and simple remedies. Other items are paid extras. For each item write {count} different "
    "lines in {language}, each 10 to 22 words: warm, curious and personal (a "
    "question or a teaser), making the reader want to see it now. Make the {count} lines feel different from each other. "
    "Never mention prices, payment, numbers, dates, guarantees, death, illness, accidents or gemstones, and never promise a "
    "specific outcome. At most one emoji, only at the start. Reply with JSON only."
)
PRODUCT_PROMPT = (
    "Return a JSON object whose keys are these product ids and whose values are lists of {count} lines in {language}.\n"
    "Products:\n{products}"
)
_product_failed: dict = {}
_product_running: set = set()


def _product_path(day: date, language: str):
    return store.data_dir() / "popup-teasers" / f"products-v2-{day.isoformat()}-{language}.json"


def validate_products(raw: object, report: list | None = None) -> dict | None:
    """Up to LINES_PER_SIGN clean lines per product; None unless at least MIN_PRODUCTS products have one."""
    report = report if report is not None else []
    if not isinstance(raw, dict):
        report.append("the reply was not a JSON object")
        return None
    lines = {product: good for product in PRODUCTS if (good := _clean_lines(raw.get(product), product, report))}
    if len(lines) < MIN_PRODUCTS:
        report.insert(0, f"only {len(lines)} of {len(PRODUCTS)} products usable")
        return None
    return lines


def generate_products(day: date, language: str, force: bool = False) -> dict | None:
    key = (day.isoformat(), language)
    with _lock:
        if key in _product_running or (not force and time.monotonic() - _product_failed.get(key, -1e9) < RETRY_AFTER_FAILURE):
            return None
        _product_running.add(key)
    try:
        name = assistant.LANGUAGES[language]
        products = "\n".join(f"{product}: {about}" for product, about in PRODUCTS.items())
        model = store.value("JYOTISHA_NUDGE_MODEL").strip() or None
        text = assistant.complete(PRODUCT_SYSTEM.format(count=LINES_PER_SIGN, language=name),
                                  PRODUCT_PROMPT.format(count=LINES_PER_SIGN, language=name, products=products),
                                  json_output=True, max_tokens=4096, model=model, timeout=45.0)
        report: list = []
        lines = None
        if text is None:
            report.append(assistant.LAST_ERROR["text"] or "no reply from the AI")
        else:
            parsed = _parse(text)
            lines = validate_products(parsed, report) if parsed is not None else None
        if lines is None:
            with _lock:
                _product_failed[key] = time.monotonic()
                LAST_REPORT[("products",) + key] = " | ".join(report)[:600] or "unknown"
            return None
        path = _product_path(day, language)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"date": day.isoformat(), "language": language, "products": lines}, ensure_ascii=False), encoding="utf-8")
        return lines
    finally:
        with _lock:
            _product_running.discard(key)


def product_teasers(day: date, language: str) -> dict | None:
    """Today's pop-up lines for the free month guide and paid add-ons: from the cache, or written now."""
    try:
        return json.loads(_product_path(day, language).read_text(encoding="utf-8"))["products"]
    except (OSError, ValueError, KeyError, TypeError):
        pass
    if not enabled():
        return None
    return generate_products(day, language)

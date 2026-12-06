"""Every evening, tell every installed app about tomorrow's special day (Ekadashi, Shivaratri, festivals...).

The words come from the app's own day guide (web/special-copy.js, a JSON block the server reads) and the
festival names from the app's locale files, so the notification says exactly what the app shows when tapped.
One message per language (Telugu, Hindi, English) goes to that language's Firebase topic, at most once per
day: the date already announced is written to the admin data folder before sending, so a restart never repeats it.
"""

from __future__ import annotations

import json
import re
import threading
from datetime import date, datetime, timedelta
from importlib.resources import files
from pathlib import Path
from zoneinfo import ZoneInfo

from jyotisha_ai import push, settings_store as store

LANGUAGES = ("te", "hi", "en")
INDIA = ZoneInfo("Asia/Kolkata")
NOTIFY = {
    "en": {"tomorrow": "🔱 Tomorrow: {title}", "more": "👉 See what to do, what to offer and what to avoid."},
    "te": {"tomorrow": "🔱 రేపు: {title}", "more": "👉 ఏం చేయాలి, ఏం సమర్పించాలి, ఏం చేయకూడదో చూడండి."},
    "hi": {"tomorrow": "🔱 कल: {title}", "more": "👉 क्या करें, क्या अर्पित करें और किनसे बचें, देखें।"},
}
_lock = threading.Lock()
_cache: dict = {}


def copy_data() -> dict:
    """The day-guide words shared with the app."""
    if "copy" not in _cache:
        text = files("jyotisha_ai.web").joinpath("special-copy.js").read_text(encoding="utf-8")
        start, end = text.index("/*SPECIAL-DATA*/") + len("/*SPECIAL-DATA*/"), text.index("/*END-SPECIAL-DATA*/")
        _cache["copy"] = json.loads(text[start:end])
    return _cache["copy"]


def festival_names(language: str) -> dict:
    key = f"festivals:{language}"
    if key not in _cache:
        try:
            text = files("jyotisha_ai.web").joinpath("locales", f"{language}.js").read_text(encoding="utf-8")
            marker = f"registry.{language} = "
            data, _ = json.JSONDecoder().raw_decode(text[text.index(marker) + len(marker):])
            _cache[key] = data.get("festivals") or {}
        except (OSError, ValueError):
            _cache[key] = {}
    return _cache[key]


def _fill(text: str, **values: str) -> str:
    for name, value in values.items():
        text = text.replace("{" + name + "}", value)
    return text


def describe(day: dict, events: list[dict], language: str) -> dict | None:
    """Title, importance and whether the day is special, as the app's guide shows it (mirrors special-copy.js)."""
    data = copy_data()
    words, english = data["SPECIAL_COPY"].get(language) or data["SPECIAL_COPY"]["en"], data["SPECIAL_COPY"]["en"]
    raw = day.get("daily_special") or {}
    base = None
    if raw.get("key") in english["titles"]:
        name_key = raw.get("name_key")
        name = name_key and raw["key"] == "ekadashi" and (words.get("ekadashiNames", {}).get(name_key) or english["ekadashiNames"].get(name_key))
        note = name_key and (words.get("ekadashiNotes", {}).get(name_key) or english["ekadashiNotes"].get(name_key))
        importance = words.get("importance", {}).get(raw["key"]) or english["importance"][raw["key"]]
        base = {"key": raw["key"], "is_special": bool(raw.get("is_special")),
                "title": _fill(words["ekadashiTitle"], name=name) if name else words.get("titles", {}).get(raw["key"]) or english["titles"][raw["key"]],
                "importance": f"{importance} {note}" if note else importance}
    festival = next((event for event in events if event.get("date") == day.get("date") and event.get("key") in data["FESTIVAL_SPECIALS"]), None)
    if festival is None:
        return base
    kind = data["FESTIVAL_SPECIALS"][festival["key"]][0]
    name = festival_names(language).get(festival["key"]) or festival_names("en").get(festival["key"]) or festival["key"]
    importance = (data["FESTIVAL_IMPORTANCE"].get(language) or data["FESTIVAL_IMPORTANCE"]["en"]).get(kind) or data["FESTIVAL_IMPORTANCE"]["en"][kind]
    return {"key": f"festival:{festival['key']}", "is_special": True, "title": f"{name} ✨", "importance": _fill(importance, name=name)}


def notification(special: dict, language: str) -> dict:
    """The evening-before message, within Firebase's title/body limits, ending on a whole sentence."""
    words = NOTIFY.get(language) or NOTIFY["en"]
    title = _fill(words["tomorrow"], title=special["title"])
    if len(title) > push.MAX_TITLE:
        title = title[: push.MAX_TITLE - 1] + "…"
    room = push.MAX_BODY - len(words["more"]) - 1
    lead = special.get("importance") or ""
    if len(lead) > room:
        kept = ""
        for sentence in re.findall(r"[^.!?।]+[.!?।]+", lead) or [lead]:
            if len((kept + sentence).strip()) > room:
                break
            kept += sentence
        lead = kept.strip() or lead[: room - 1] + "…"
    return {"title": title, "body": f"{lead}\n{words['more']}"}


def settings() -> dict:
    hour, minute = store.number("JYOTISHA_SPECIAL_EVE_PUSH_HOUR", 19), store.number("JYOTISHA_SPECIAL_EVE_PUSH_MINUTE", 0)
    return {"on": store.value("JYOTISHA_SPECIAL_EVE_PUSH_ON", "1") == "1",
            "hour": hour if 0 <= hour <= 23 else 19, "minute": minute if 0 <= minute <= 59 else 0,
            "city": store.value("JYOTISHA_SPECIAL_EVE_PUSH_CITY", "Hyderabad, IN").strip() or "Hyderabad, IN"}


def _marker() -> Path:
    return store.data_dir() / "special-eve-push.json"


def _last_announced() -> str:
    try:
        return str(json.loads(_marker().read_text(encoding="utf-8")).get("date", ""))
    except (OSError, ValueError, AttributeError):
        return ""


def _remember(target: date, result: str) -> None:
    path = _marker()
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps({"date": target.isoformat(), "result": result, "at": datetime.now(INDIA).isoformat(timespec="seconds")}), encoding="utf-8")
    temporary.replace(path)


def run_due(root: Path, now: datetime | None = None, sender=None) -> str:
    """Announce tomorrow once its evening time has come. Returns what happened (for logs and tests)."""
    from jyotisha_ai.day_panchang import day_panchang, month_calendar

    config = settings()
    now = (now or datetime.now(INDIA)).astimezone(INDIA)
    if not config["on"]:
        return "off"
    if (now.hour, now.minute) < (config["hour"], config["minute"]) or now.hour >= 23:
        return "not yet"   # and never late at night: after 23:00 that evening is skipped
    target = now.date() + timedelta(days=1)
    with _lock:
        if _last_announced() == target.isoformat():
            return "already sent"
        if sender is None and not push.status()["ready"]:
            return "push not set up"
        day = day_panchang(root, target.isoformat(), config["city"])
        events = month_calendar(root, target.year, target.month, config["city"]).get("events") or []
        _remember(target, "started")   # before sending: a crash or restart never sends twice
        if not (describe(day, events, "en") or {}).get("is_special"):
            _remember(target, "ordinary day")
            return "ordinary day"
        send = sender or push.send
        sent = []
        for language in LANGUAGES:
            special = describe(day, events, language)
            message = push.validate(**notification(special, language), audience=language, page="mantra",
                                    languages=LANGUAGES, ask="", day=target.isoformat())
            try:
                send(message)
                sent.append(language)
            except push.PushError as exc:
                store.log_event("PUSH", "special-eve failed", message["topic"], str(exc), "auto")
        _remember(target, f"sent {','.join(sent) or 'none'}")
        if sent:
            store.log_event("PUSH", "special-eve", ",".join(sent), describe(day, events, "en")["title"], "auto")
        return f"sent {','.join(sent)}" if sent else "failed"


def start(root: Path, interval: float = 60.0) -> threading.Thread:
    """Check once a minute in the background; errors are logged and the next minute tries again."""
    stop = threading.Event()

    def loop() -> None:
        while not stop.wait(interval):
            try:
                run_due(root)
            except Exception as exc:  # noqa: BLE001 - a background job must never die
                print(f"special-day notification: {exc}", flush=True)

    thread = threading.Thread(target=loop, name="special-eve-push", daemon=True)
    thread.stop = stop  # type: ignore[attr-defined]
    thread.start()
    return thread

"""Every morning, today's Panchang as a Firebase notification, so it keeps coming even when the app is not opened.

The phone's own scheduled notifications can be wiped by battery managers (Redmi/Xiaomi, Oppo, Vivo...) when the app
is not opened for a day or two. A Firebase message does not depend on alarms saved on the phone.

Each app subscribes to one topic, "morning-<language>-<HHMM>", for its language and the time the user chose (rounded
down to the half hour). Every half hour the server sends that slot's message to the three language topics; a topic
nobody listens to costs nothing. The Panchang is for one city (set in the admin panel), like the evening special-day
message, so Rahu Kalam names that city. No device list is stored.
"""

from __future__ import annotations

import json
import threading
from datetime import date, datetime
from importlib.resources import files
from pathlib import Path
from zoneinfo import ZoneInfo

from jyotisha_ai import push, settings_store as store, special_push

LANGUAGES = ("te", "hi", "en")
INDIA = ZoneInfo("Asia/Kolkata")
SLOT_MINUTES = 30
LATE_MINUTES = 20   # after a restart, a slot is still sent if at most this late; older slots are skipped
TITHI_EN = ("Pratipad", "Dvitiya", "Tritiya", "Chaturthi", "Panchami", "Shashthi", "Saptami", "Ashtami", "Navami",
            "Dasami", "Ekadasi", "Dvadasi", "Trayodasi", "Chaturdasi")
NAKSHATRA_EN = ("Asvini", "Bharani", "Krittika", "Rohini", "Mrigasiras", "Ardra", "Punarvasu", "Pushya", "Aslesha",
                "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Svati", "Visakha", "Anuradha",
                "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha", "Sravana", "Dhanishta", "Satabhisaj",
                "Purva Bhadrapada", "Uttara Bhadrapada", "Revati")
WEEKDAYS_EN = ("Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday")
WORDS = {
    "en": {"rahu": "Rahu Kalam", "more": "👉 Tap for today’s full Panchang."},
    "te": {"rahu": "రాహు కాలం", "more": "👉 ఈ రోజు పూర్తి పంచాంగం కోసం తాకండి."},
    "hi": {"rahu": "राहु काल", "more": "👉 आज का पूरा पंचांग देखने के लिए टैप करें।"},
}
_lock = threading.Lock()
_cache: dict = {}


def topic(language: str, hour: int, minute: int) -> str:
    return f"morning-{language}-{hour:02d}{minute - minute % SLOT_MINUTES:02d}"


def _locale(language: str) -> dict:
    if language not in _cache:
        try:
            text = files("jyotisha_ai.web").joinpath("locales", f"{language}.js").read_text(encoding="utf-8")
            marker = f"registry.{language} = "
            _cache[language], _ = json.JSONDecoder().raw_decode(text[text.index(marker) + len(marker):])
        except (OSError, ValueError):
            _cache[language] = {}
    return _cache[language]


def tithi_name(index: int, language: str) -> str:
    names = _locale(language).get("names") if language != "en" else None
    if names:
        if index == 15:
            return names["purnima"]
        if index == 30:
            return names["amavasya"]
        return f"{names['shukla'] if index < 15 else names['krishna']} {names['tithi'][(index - 1) % 15]}"
    return "Purnima" if index == 15 else "Amavasya" if index == 30 else f"{'Shukla' if index < 15 else 'Krishna'} {TITHI_EN[(index - 1) % 15]}"


def nakshatra_name(index: int, language: str) -> str:
    names = _locale(language).get("names") if language != "en" else None
    return names["nakshatra"][index - 1] if names else NAKSHATRA_EN[index - 1]


def weekday_name(sunday_first: int, language: str) -> str:
    calendar = _locale(language).get("calendar") if language != "en" else None
    return calendar["weekdays"][sunday_first] if calendar else WEEKDAYS_EN[sunday_first]


def _clock(iso: str) -> str:
    hour, minute = int(iso[11:13]), iso[14:16]
    return f"{hour % 12 or 12}:{minute} {'AM' if hour < 12 else 'PM'}"


def _at(spans: list, moment: str) -> dict:
    """The span covering ``moment`` (both are local "YYYY-MM-DDTHH:MM" text), else the first."""
    return next((span for span in spans if span["starts_at"] <= moment < span["ends_at"]), spans[0])


def _fit(text: str, limit: int) -> str:
    return text if len(text) <= limit else text[: limit - 1] + "…"


def message(day: dict, events: list[dict], language: str, slot: str, city: str) -> dict:
    """Title and body for one language at one slot (``slot`` is "HH:MM" local)."""
    words = WORDS.get(language) or WORDS["en"]
    special = special_push.describe(day, events, language)
    if special and special.get("is_special"):
        note = special_push.notification(special, language)["body"].split("\n")[0]
        return {"title": _fit(f"🔱 {special['title']}", push.MAX_TITLE), "body": _fit(f"{note}\n{words['more']}", push.MAX_BODY),
                "page": "mantra", "day": day["date"]}
    moment = f"{day['date']}T{slot}"
    weekday = weekday_name(int(day["weekday_index_sunday_first"]) - 1, language) if day.get("weekday_index_sunday_first") else ""
    tithi = tithi_name(_at(day["tithi"], moment)["index"], language)
    star = nakshatra_name(_at(day["nakshatra"], moment)["index"], language)
    rahu = (day.get("timings") or {}).get("rahu_kalam")
    city_short = city.split(",")[0].strip()
    lines = [f"✨ {star}"]
    if rahu:
        lines.append(f"⏳ {words['rahu']} {_clock(rahu[0])}–{_clock(rahu[1])} ({city_short})")
    lines.append(words["more"])
    title = f"🌅 {weekday} · {tithi}" if weekday else f"🌅 {tithi}"
    return {"title": _fit(title, push.MAX_TITLE), "body": _fit("\n".join(lines), push.MAX_BODY), "page": "home", "day": ""}


def settings() -> dict:
    return {"on": store.value("JYOTISHA_MORNING_PUSH_ON", "1") == "1",
            "city": store.value("JYOTISHA_MORNING_PUSH_CITY", "").strip() or special_push.settings()["city"]}


def _marker() -> Path:
    return store.data_dir() / "morning-push.json"


def _sent_slots(today: date) -> list[str]:
    try:
        data = json.loads(_marker().read_text(encoding="utf-8"))
        return list(data.get("slots", [])) if data.get("date") == today.isoformat() else []
    except (OSError, ValueError, AttributeError):
        return []


def _remember(today: date, slots: list[str]) -> None:
    path = _marker()
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps({"date": today.isoformat(), "slots": slots}), encoding="utf-8")
    temporary.replace(path)


def run_due(root: Path, now: datetime | None = None, sender=None) -> str:
    """Send the current half-hour slot once. Returns what happened (for logs and tests)."""
    from jyotisha_ai.day_panchang import day_panchang, month_calendar

    config = settings()
    now = (now or datetime.now(INDIA)).astimezone(INDIA)
    if not config["on"]:
        return "off"
    slot_minute = now.minute - now.minute % SLOT_MINUTES
    if now.minute - slot_minute > LATE_MINUTES:
        return "not yet"
    slot = f"{now.hour:02d}:{slot_minute:02d}"
    today = now.date()
    with _lock:
        sent_slots = _sent_slots(today)
        if slot in sent_slots:
            return "already sent"
        if sender is None and not push.status()["ready"]:
            return "push not set up"
        _remember(today, [*sent_slots, slot])   # before sending: a crash or restart never sends twice
        key = ("day", today.isoformat(), config["city"])
        if _cache.get("day_key") != key:
            day = day_panchang(root, today.isoformat(), config["city"])
            events = month_calendar(root, today.year, today.month, config["city"]).get("events") or []
            _cache.update(day_key=key, day=day, events=events)
        day, events = _cache["day"], _cache["events"]
        send = sender or push.send
        sent = []
        for language in LANGUAGES:
            text = message(day, events, language, slot, config["city"])
            try:
                send({**text, "topic": topic(language, now.hour, slot_minute), "ask": ""})
                sent.append(language)
            except push.PushError as exc:
                store.log_event("PUSH", "morning failed", topic(language, now.hour, slot_minute), str(exc), "auto")
        return f"sent {slot} {','.join(sent)}" if sent else "failed"


def start(root: Path, interval: float = 60.0) -> threading.Thread:
    """Check once a minute in the background; errors are logged and the next minute tries again."""
    stop = threading.Event()

    def loop() -> None:
        while not stop.wait(interval):
            try:
                run_due(root)
            except Exception as exc:  # noqa: BLE001 - a background job must never die
                print(f"morning notification: {exc}", flush=True)

    thread = threading.Thread(target=loop, name="morning-push", daemon=True)
    thread.stop = stop  # type: ignore[attr-defined]
    thread.start()
    return thread

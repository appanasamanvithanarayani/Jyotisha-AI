from datetime import datetime

import pytest

from jyotisha_ai import morning_push, push
from jyotisha_ai.special_push import INDIA

DAY = {
    "date": "2026-12-14", "weekday_index_sunday_first": 2,
    "tithi": [{"index": 5, "starts_at": "2026-12-13T20:00", "ends_at": "2026-12-14T22:00"}],
    "nakshatra": [{"index": 1, "starts_at": "2026-12-13T10:00", "ends_at": "2026-12-14T09:00"},
                  {"index": 2, "starts_at": "2026-12-14T09:00", "ends_at": "2026-12-15T08:00"}],
    "timings": {"rahu_kalam": ["2026-12-14T07:58", "2026-12-14T09:21"]},
    "daily_special": {},
}


@pytest.fixture
def data(monkeypatch, tmp_path):
    monkeypatch.setenv("JYOTISHA_DATA_DIR", str(tmp_path))
    monkeypatch.setattr("jyotisha_ai.day_panchang.day_panchang", lambda root, iso, city: {**DAY, "date": iso})
    monkeypatch.setattr("jyotisha_ai.day_panchang.month_calendar", lambda root, year, month, city: {"events": []})
    morning_push._cache.pop("day_key", None)
    return tmp_path


def test_topic_rounds_to_the_half_hour():
    assert morning_push.topic("te", 6, 0) == "morning-te-0600"
    assert morning_push.topic("hi", 6, 45) == "morning-hi-0630"


def test_ordinary_morning_in_each_language():
    english = morning_push.message(DAY, [], "en", "06:30", "Hyderabad, IN")
    assert english["title"] == "🌅 Monday · Shukla Panchami"
    assert "✨ Asvini" in english["body"] and "Rahu Kalam 7:58 AM–9:21 AM (Hyderabad)" in english["body"]
    later = morning_push.message(DAY, [], "en", "10:00", "Hyderabad, IN")
    assert "✨ Bharani" in later["body"]          # the star running at that slot
    telugu = morning_push.message(DAY, [], "te", "06:30", "Hyderabad, IN")
    assert any("ఀ" <= ch <= "౿" for ch in telugu["title"]) and "రాహు కాలం" in telugu["body"]
    for language in morning_push.LANGUAGES:
        text = morning_push.message(DAY, [], language, "06:30", "Hyderabad, IN")
        assert len(text["title"]) <= push.MAX_TITLE and len(text["body"]) <= push.MAX_BODY and text["page"] == "home"


def test_each_slot_is_sent_once_to_every_language(data):
    sent = []
    now = datetime(2026, 12, 14, 6, 31, tzinfo=INDIA)
    assert morning_push.run_due(data, now, sender=sent.append) == "sent 06:30 te,hi,en"
    assert [m["topic"] for m in sent] == ["morning-te-0630", "morning-hi-0630", "morning-en-0630"]
    assert morning_push.run_due(data, now.replace(minute=40), sender=sent.append) == "already sent"
    assert morning_push.run_due(data, now.replace(minute=55), sender=sent.append) == "not yet"   # too late for 06:30
    assert morning_push.run_due(data, now.replace(hour=7, minute=0), sender=sent.append) == "sent 07:00 te,hi,en"
    assert len(sent) == 6


def test_off_switch(data, monkeypatch):
    monkeypatch.setenv("JYOTISHA_MORNING_PUSH_ON", "0")
    assert morning_push.run_due(data, datetime(2026, 12, 14, 6, 30, tzinfo=INDIA), sender=lambda m: None) == "off"

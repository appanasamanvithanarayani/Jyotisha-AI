from datetime import datetime
from pathlib import Path

import pytest

from jyotisha_ai import push, special_push, settings_store as store

ROOT = Path(__file__).resolve().parents[1]
INDIA = special_push.INDIA


@pytest.fixture(autouse=True)
def data_folder(tmp_path, monkeypatch):
    monkeypatch.setenv("JYOTISHA_DATA_DIR", str(tmp_path))
    yield tmp_path


def test_words_come_from_the_apps_day_guide_and_locales():
    day = {"date": "2026-12-04", "daily_special": {"key": "ekadashi", "name_key": "utpanna", "is_special": True}}
    te = special_push.describe(day, [], "te")
    assert te["title"] == "ఉత్పన్న ఏకాదశి 🙏" and "ఏకాదశి దేవి" in te["importance"]
    message = special_push.notification(te, "te")
    assert message["title"] == "🔱 రేపు: ఉత్పన్న ఏకాదశి 🙏" and len(message["body"]) <= push.MAX_BODY
    festival = special_push.describe({"date": "2026-11-24", "daily_special": {"key": "purnima", "is_special": True}},
                                     [{"date": "2026-11-24", "key": "karthika_purnima"}], "te")
    assert festival["title"].startswith("కార్తీక పౌర్ణమి")


def test_sends_once_each_evening_in_three_languages_and_only_for_special_days():
    sent = []
    evening = datetime(2026, 12, 19, 19, 5, tzinfo=INDIA)   # tomorrow, 20 Dec 2026, is Vaikunta Ekadashi
    assert special_push.run_due(ROOT, datetime(2026, 12, 19, 18, 59, tzinfo=INDIA), sent.append) == "not yet"
    assert special_push.run_due(ROOT, evening, sent.append) == "sent te,hi,en"
    assert [m["topic"] for m in sent] == ["lang-te", "lang-hi", "lang-en"]
    assert all(m["page"] == "mantra" and m["day"] == "2026-12-20" for m in sent)
    assert "వైకుంఠ" in sent[0]["title"]
    assert special_push.run_due(ROOT, evening.replace(minute=30), sent.append) == "already sent"
    assert len(sent) == 3
    # 9 Dec 2026 (the evening of the 8th) is an ordinary Wednesday: nothing goes out.
    assert special_push.run_due(ROOT, datetime(2026, 12, 8, 19, 1, tzinfo=INDIA), sent.append) == "ordinary day"
    assert len(sent) == 3


def test_switching_it_off_in_the_panel_stops_it():
    store.update({"JYOTISHA_SPECIAL_EVE_PUSH_ON": "0"}, "test")
    assert special_push.run_due(ROOT, datetime(2026, 12, 19, 19, 5, tzinfo=INDIA), lambda m: None) == "off"

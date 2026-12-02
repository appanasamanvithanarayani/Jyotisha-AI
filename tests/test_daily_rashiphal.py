"""AI-written daily Rashiphal and calculated lucky factors. The AI is stubbed; no network."""

import json
from datetime import date, datetime, timezone

import pytest

from jyotisha_ai import daily_rashiphal
from jyotisha_ai.webapp import rashiphal_status

PARAGRAPH = "A calm and steady day. " * 12


def test_lucky_factors_follow_the_weekday_lord_and_the_sign_lord():
    lucky = daily_rashiphal.lucky(date(2026, 11, 13))   # a Friday: Venus -> white/pink, south-east, 6 first
    assert set(lucky) == {str(n) for n in range(1, 13)}
    assert {item["planet"] for item in lucky.values()} == {"Venus"}
    # The same as a published Telugu calendar app that day (Mithuna to Meena).
    assert [lucky[str(s)]["numbers"] for s in range(3, 13)] == [
        [6, 5], [6, 2, 7], [6, 1, 4], [6, 5], [6], [6, 9], [6, 3], [6, 8], [6, 8], [6, 3]]
    # The sign's own colour and direction follow its most favourable transit: Jupiter for Mesha, Mercury for Meena.
    assert (lucky["1"]["sign_planet"], lucky["6"]["sign_planet"], lucky["12"]["sign_planet"]) == ("Jupiter", "Venus", "Mercury")
    sunday = daily_rashiphal.lucky(date(2026, 11, 15))
    assert sunday["1"]["planet"] == "Sun" and sunday["1"]["numbers"] == [1, 4, 9]
    assert all(1 <= n <= 9 for item in lucky.values() for n in item["numbers"])


def test_transit_facts_match_the_apps_count():
    facts = daily_rashiphal.facts_for(1, daily_rashiphal.transits(date(2026, 11, 13)))
    assert facts.startswith("1 Aries: 2 of 9 favourable")


def test_validate_needs_all_twelve_clean_paragraphs():
    good = {str(n): PARAGRAPH for n in range(1, 13)}
    assert len(daily_rashiphal.validate(good)) == 12
    report = []
    assert daily_rashiphal.validate({**good, "5": "too short"}, report) is None and "sign 5: length" in " ".join(report)
    report = []
    assert daily_rashiphal.validate({**good, "7": PARAGRAPH + " Wear this gemstone."}, report) is None
    assert "banned word" in " ".join(report)


@pytest.fixture
def ai(monkeypatch):
    calls = []

    def complete(system, prompt, **kwargs):
        calls.append((system, prompt))
        return json.dumps({str(n): PARAGRAPH for n in range(1, 13)})

    monkeypatch.setattr(daily_rashiphal.assistant, "complete", complete)
    monkeypatch.setattr(daily_rashiphal.assistant, "available", lambda: True)
    daily_rashiphal._failed.clear()
    return calls


def test_endpoint_writes_once_per_day_and_language_and_always_gives_lucky_factors(ai, monkeypatch):
    today = datetime.now(timezone.utc).date().isoformat()
    first = rashiphal_status({"date": today, "language": "te"})
    assert first["status"] == "ok" and len(first["readings"]) == 12 and len(first["lucky"]) == 12
    assert "Telugu" in ai[0][0] and "1 Aries:" in ai[0][1]                      # the transit facts reach the AI
    assert rashiphal_status({"date": today, "language": "te"})["readings"] == first["readings"] and len(ai) == 1
    monkeypatch.setenv("JYOTISHA_AI_RASHIPHAL", "0")
    off = rashiphal_status({"date": today, "language": "hi"})
    assert off["status"] == "off" and off["readings"] is None and len(off["lucky"]) == 12
    for bad in ({"date": today, "language": "xx"}, {"date": "2001-01-01", "language": "te"}):
        with pytest.raises(ValueError):
            rashiphal_status(bad)


# ---- Pop-up lines for "see this week's Rashiphal?" ----
from jyotisha_ai import popup_teasers  # noqa: E402
from jyotisha_ai.webapp import rashiphal_teasers_status  # noqa: E402

LINES = ["Curious which days are yours this week? The stars have answers, and simple remedies too.",
         "Your week has a few lucky days tucked away. Want to know which ones and how to make them count?",
         "Make this week beautiful: see your favourable days and the easy remedies for the rest."]


def test_teasers_need_a_clean_line_for_every_sign():
    good = {str(n): LINES for n in range(1, 13)}
    assert popup_teasers.validate(good)["4"] == LINES
    report = []
    one_bad = {**good, "3": ["Pay ₹9 to unlock your week now, it is the best week ever!", LINES[0]]}
    assert popup_teasers.validate(one_bad, report)["3"] == [LINES[0]] and "number or price" in " ".join(report)
    report = []
    one_sign_out = popup_teasers.validate({**good, "9": ["Wear this gemstone for a lucky week ahead, friend!"]}, report)
    assert "9" not in one_sign_out and len(one_sign_out) == 11 and "banned word" in " ".join(report)   # app's own lines for that sign
    report = []
    assert popup_teasers.validate({str(n): good[str(n)] for n in range(1, 9)}, report) is None and "only 8 of 12" in report[0]
    cancer = popup_teasers.validate({**good, "4": ["Cancer, your week has a soft glow. Want to see your best days and remedies?"]})
    assert cancer["4"][0].startswith("Cancer,")   # the sign's name is not the banned illness word


def test_teasers_endpoint_writes_once_per_day_and_language(monkeypatch, tmp_path):
    monkeypatch.setenv("JYOTISHA_DATA_DIR", str(tmp_path))
    calls = []

    def complete(system, prompt, **kwargs):
        calls.append(system)
        return json.dumps({str(n): LINES for n in range(1, 13)})

    monkeypatch.setattr(popup_teasers.assistant, "complete", complete)
    monkeypatch.setattr(popup_teasers.assistant, "available", lambda: True)
    popup_teasers._failed.clear()
    today = datetime.now(timezone.utc).date().isoformat()
    first = rashiphal_teasers_status({"date": today, "language": "te"})
    assert first["status"] == "ok" and first["teasers"]["12"] == LINES
    assert "Telugu" in calls[0] and "remedies" in calls[0]
    again = rashiphal_teasers_status({"date": today, "language": "te"})
    assert again["teasers"] == first["teasers"] and len(calls) == 1      # cached for everyone
    with pytest.raises(ValueError):
        rashiphal_teasers_status({"date": "2001-01-01", "language": "te"})
    monkeypatch.setattr(popup_teasers.assistant, "available", lambda: False)
    assert rashiphal_teasers_status({"date": today, "language": "hi"}) == {"status": "off", "teasers": None}


def test_ordinary_english_words_are_not_mistaken_for_prices():
    lines = {str(n): ["Which days are yours this week? The stars and their remedies are waiting for you."] for n in range(1, 13)}
    assert popup_teasers.validate(lines) is not None
    priced = popup_teasers.validate({**lines, "2": ["Only Rs nine to see what the stars hold for you this week!"]})
    assert "2" not in priced and len(priced) == 11   # a real price mention is still dropped


def test_product_pop_up_lines_cover_the_paid_add_ons(monkeypatch, tmp_path):
    from jyotisha_ai.webapp import popup_teasers_status
    monkeypatch.setenv("JYOTISHA_DATA_DIR", str(tmp_path))
    good = {product: LINES for product in popup_teasers.PRODUCTS}
    assert set(popup_teasers.validate_products(good)) == set(popup_teasers.PRODUCTS)
    assert "palm_detailed" not in popup_teasers.validate_products({**good, "palm_detailed": ["Unlock for Rs nine today, the best ever!"]})
    assert popup_teasers.validate_products({product: LINES for product in list(popup_teasers.PRODUCTS)[:6]}) is None
    calls = []
    monkeypatch.setattr(popup_teasers.assistant, "complete", lambda system, prompt, **kw: calls.append(prompt) or json.dumps(good))
    monkeypatch.setattr(popup_teasers.assistant, "available", lambda: True)
    popup_teasers._product_failed.clear()
    today = datetime.now(timezone.utc).date().isoformat()
    first = popup_teasers_status({"date": today, "language": "en"})
    assert first["status"] == "ok" and first["teasers"]["tarot_detailed"] == LINES and "partner_portrait" in calls[0]
    assert "monthly_complete_guide_free" in calls[0]
    assert popup_teasers_status({"date": today, "language": "en"})["teasers"] == first["teasers"] and len(calls) == 1

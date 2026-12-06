"""Paid AI reports: request checks, validation of the AI's sections and remedies (AI stubbed; no network)."""

import json

import pytest

from jyotisha_ai import paid_reports
from jyotisha_ai.webapp import _payments_config  # noqa: F401 - the module imports cleanly with the new route

TEXT = "Your chart shows a steady, caring nature and a good sense of timing in work and family matters. " * 2
GOOD = {"sections": [{"title": f"Section {n}", "text": TEXT} for n in range(6)],
        "remedies": ["Light a lamp before Lord Hanuman on Tuesdays and recite the Hanuman Chalisa.", "Wear a costly gemstone.", "short"]}


def test_request_checks():
    for bad in ({"kind": "x", "language": "en", "facts": ["a"]}, {"kind": "sign_match_full", "language": "xx", "facts": ["a"]},
                {"kind": "sign_match_full", "language": "en", "facts": []}, {"kind": "sign_match_full", "language": "en", "facts": ["a" * 800]}):
        with pytest.raises(ValueError):
            paid_reports.check_request(bad)
    assert paid_reports.check_request({"kind": "dosha_remedies", "language": "te", "facts": ["Kuja dosha: present"]})[0] == "dosha_remedies"


def test_sections_and_remedies_are_checked(monkeypatch):
    calls = []
    monkeypatch.setattr(paid_reports.assistant, "available", lambda: True)
    monkeypatch.setattr(paid_reports.assistant, "complete", lambda system, prompt, **kw: calls.append((system, prompt)) or json.dumps(GOOD))
    result = paid_reports.report({"kind": "kundli_complete", "language": "te", "facts": ["Lagna: Leo", "Moon: Pisces"]})
    assert result["status"] == "ok" and len(result["report"]["sections"]) == 6
    assert result["report"]["remedies"] == [GOOD["remedies"][0]]          # the gemstone and the too-short one are dropped
    system, prompt = calls[0]
    assert "Telugu" in system and "Lagna: Leo" in prompt and "where you stand now" in prompt
    assert "pantulu" in system and "SPEAKS" in system and "Never mention AI" in system and "years and months of the dasha periods" in system
    monkeypatch.setattr(paid_reports.assistant, "complete", lambda *a, **k: json.dumps({"sections": GOOD["sections"][:2]}))
    assert paid_reports.report({"kind": "sign_match_full", "language": "en", "facts": ["Aries", "Leo"]}) == {"status": "unavailable", "report": None}
    monkeypatch.setattr(paid_reports.assistant, "available", lambda: False)
    assert paid_reports.report({"kind": "sign_match_full", "language": "en", "facts": ["Aries"]}) == {"status": "off", "report": None}


def test_a_report_without_remedies_is_asked_for_once_more(monkeypatch):
    replies = [json.dumps({"sections": GOOD["sections"]}),
               json.dumps({**GOOD, "remedies": ["Light a lamp before Lord Hanuman on Tuesdays and recite the Hanuman Chalisa."] * 1
                           + ["Offer water to the Sun every morning while chanting the Gayatri mantra softly."]
                           + ["Feed cows or birds on Saturdays; a small kindness steadies Saturn's influence."]})]
    calls = []
    monkeypatch.setattr(paid_reports.assistant, "available", lambda: True)
    monkeypatch.setattr(paid_reports.assistant, "complete", lambda *a, **k: calls.append(1) or replies[len(calls) - 1])
    result = paid_reports.report({"kind": "kundli_complete", "language": "en", "facts": ["Lagna: Leo"]})
    assert len(calls) == 2 and len(result["report"]["remedies"]) == 3
    calls.clear(); replies[1] = json.dumps({"sections": GOOD["sections"]})                 # still none: keep the report anyway
    assert paid_reports.report({"kind": "kundli_complete", "language": "en", "facts": ["Lagna: Leo"]})["status"] == "ok"


def test_remedies_given_as_small_objects_are_kept(monkeypatch):
    shaped = {**GOOD, "remedies": [{"title": "Saturday lamp", "text": "Light a sesame-oil lamp before Lord Hanuman every Saturday evening."}] * 3}
    monkeypatch.setattr(paid_reports.assistant, "available", lambda: True)
    monkeypatch.setattr(paid_reports.assistant, "complete", lambda *a, **k: json.dumps(shaped))
    remedies = paid_reports.report({"kind": "dosha_remedies", "language": "en", "facts": ["Kuja dosha: yes"]})["report"]["remedies"]
    assert remedies[0] == "Saturday lamp: Light a sesame-oil lamp before Lord Hanuman every Saturday evening."


def test_each_period_can_carry_its_own_remedy_or_tip(monkeypatch):
    sections = [{"title": "From 2027: Mercury", "text": TEXT, "remedy": "Chant Om Budhaya Namaha on Wednesdays and keep a small notebook of plans."},
                {"title": "Health", "text": TEXT, "remedy": "Wear a gemstone ring."}, {"title": "Career", "text": TEXT}]
    monkeypatch.setattr(paid_reports.assistant, "available", lambda: True)
    monkeypatch.setattr(paid_reports.assistant, "complete", lambda *a, **k: json.dumps({"sections": sections, "remedies": [GOOD["remedies"][0]] * 3}))
    found = paid_reports.report({"kind": "kundli_complete", "language": "en", "facts": ["Lagna: Leo"]})["report"]["sections"]
    assert found[0]["remedy"].startswith("Chant Om Budhaya") and "remedy" not in found[1] and "remedy" not in found[2]

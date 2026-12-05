"""AI may propose a locality, but only approved catalog cities reach calculations."""

from pathlib import Path

from jyotisha_ai import place_normalizer

ROOT = Path(__file__).resolve().parents[1]


def test_exact_catalog_city_does_not_call_ai(monkeypatch):
    monkeypatch.setattr(place_normalizer.assistant, "complete", lambda *a, **k: (_ for _ in ()).throw(AssertionError("AI called")))
    assert place_normalizer.verified_place(ROOT, "Yelahanka, IN") == ("Yelahanka, IN", False)


def test_gemini_locality_is_verified_in_catalog(monkeypatch):
    monkeypatch.setattr(place_normalizer.assistant, "provider", lambda: "gemini")
    monkeypatch.setattr(place_normalizer.assistant, "complete", lambda *a, **k: '{"city":"Bengaluru","country_code":"IN"}')
    place_normalizer._candidate_cache.clear()
    assert place_normalizer.verified_place(ROOT, "Near Bengaluru, IN") == ("Bengaluru, IN", True)


def test_rejects_wrong_country_and_uncatalogued_proposals(monkeypatch):
    monkeypatch.setattr(place_normalizer.assistant, "provider", lambda: "gemini")
    monkeypatch.setattr(place_normalizer.assistant, "complete", lambda *a, **k: '{"city":"London","country_code":"GB"}')
    place_normalizer._candidate_cache.clear()
    assert place_normalizer.verified_place(ROOT, "Near Bengaluru, IN") == ("Near Bengaluru, IN", False)
    monkeypatch.setattr(place_normalizer.assistant, "complete", lambda *a, **k: '{"city":"Imaginary City","country_code":"IN"}')
    place_normalizer._candidate_cache.clear()
    assert place_normalizer.verified_place(ROOT, "Near Bengaluru, IN") == ("Near Bengaluru, IN", False)


def test_only_indian_panchang_uses_the_explicit_delhi_reference(monkeypatch):
    monkeypatch.setattr(place_normalizer.assistant, "provider", lambda: None)
    assert place_normalizer.panchang_place(ROOT, "Unknown locality, IN") == ("Delhi, IN", "india_reference")
    assert place_normalizer.panchang_place(ROOT, "Yelahanka, IN") == ("Yelahanka, IN", "exact")
    assert place_normalizer.panchang_place(ROOT, "Unknown locality, GB") == ("Unknown locality, GB", "unresolved")
    assert place_normalizer.verified_place(ROOT, "Unknown locality, IN") == ("Unknown locality, IN", False)

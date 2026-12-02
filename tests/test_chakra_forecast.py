from datetime import date

from jyotisha_ai import chakra_forecast


def test_birthday_periods_keep_three_independent_natal_anchors(monkeypatch):
    monkeypatch.setattr(chakra_forecast, "_moon_star", lambda day: 11)
    monkeypatch.setattr(chakra_forecast, "transits", lambda day: {
        "Jupiter": 3, "Saturn": 7, "Rahu": 10, "Ketu": 4,
    })
    positions = {name: {"rashi_index": sign} for name, sign in {
        "Sun": 1, "Moon": 4, "Mars": 7, "Mercury": 2, "Jupiter": 3,
        "Venus": 5, "Saturn": 6, "Rahu": 8, "Ketu": 2,
    }.items()}
    chart = {"ascendant": {"rashi_index": 5}, "positions": positions,
             "panchanga_at_birth": {"nakshatra_index": 9}}
    result = chakra_forecast.calculate(chart, {}, date(1995, 8, 15), date(2026, 8, 14))
    periods = result["sudarshana"]
    assert len(periods) == 10
    assert (periods[0]["start"], periods[0]["end"], periods[0]["house"]) == ("2025-08-15", "2026-08-15", 7)
    assert [ring["sign"] for ring in periods[0]["rings"]] == [11, 10, 7]
    assert periods[0]["rings"][2]["occupants"] == ["Mars"]
    assert (periods[1]["start"], periods[1]["house"]) == ("2026-08-15", 8)
    assert periods[-1]["end"] == "2035-08-15"
    assert result["tara"] == {"index": 3, "name": "Vipat"}
    assert periods[0]["slow_transits"][0]["house_from_moon"] == 12


def test_february_29_birthdays_use_explicit_february_28_convention():
    assert chakra_forecast._birthday(date(2000, 2, 29), 2025) == date(2025, 2, 28)
    assert chakra_forecast._birthday(date(2000, 2, 29), 2028) == date(2028, 2, 29)

"""Transparent birthday-year Sudarshana and 27-star/slow-transit Chakra timing.

The second layer is deliberately named Navatara + gochara, not Sarvatobhadra:
the latter needs a declared 28-star grid and ray table that this app does not use.
"""

from __future__ import annotations

from datetime import date, datetime, timezone

import astronomy

from jyotisha_ai.ayanamsha import true_lahiri_for_utc
from jyotisha_ai.daily_rashiphal import GOCHARA_GOOD, IST, transits
from jyotisha_ai.kundli_details import SIGN_LORDS
from jyotisha_ai.sky_spans import _sidereal

SLOW_PLANETS = ("Jupiter", "Saturn", "Rahu", "Ketu")
RINGS = ("Lagna", "Moon", "Sun")
ASPECTS = {"Mars": (4, 7, 8), "Jupiter": (5, 7, 9), "Saturn": (3, 7, 10)}
TARAS = ("Janma", "Sampat", "Vipat", "Kshema", "Pratyak", "Sadhana", "Naidhana", "Mitra", "Parama Mitra")
HOUSE_TOPICS = ("self and direction", "resources and speech", "effort and communication", "home and roots",
                "learning and creativity", "work and routines", "partnerships", "change and shared matters",
                "belief and mentors", "career and public work", "friends and gains", "rest and expenses")


def _birthday(born: date, year: int) -> date:
    """Use February 28 in a non-leap year for a February 29 birthday."""
    try:
        return born.replace(year=year)
    except ValueError:
        return date(year, 2, 28)


def _moon_star(day: date) -> int:
    moment = datetime(day.year, day.month, day.day, 6, tzinfo=IST).astimezone(timezone.utc)
    when = astronomy.Time.Make(moment.year, moment.month, moment.day, moment.hour, moment.minute, 0)
    ayanamsha, _ = true_lahiri_for_utc(moment)
    return int(_sidereal(astronomy.Body.Moon, when, ayanamsha) // (360 / 27)) + 1


def _dasha_on(details: dict, day: date) -> str | None:
    for period in ((details.get("dasha") or {}).get("mahadasha") or []):
        if period.get("start", "") <= day.isoformat() < period.get("end", ""):
            return period.get("lord")
    return None


def _ring(chart: dict, anchor: str, house: int) -> dict:
    lagna = chart["ascendant"]["rashi_index"]
    positions = dict(chart["positions"])
    sign = lagna if anchor == "Lagna" else positions[anchor]["rashi_index"]
    active = (sign + house - 2) % 12 + 1
    lord = SIGN_LORDS[active - 1]
    occupants = [name for name, row in positions.items() if row["rashi_index"] == active]
    aspects = [name for name, row in positions.items()
               if name not in ("Rahu", "Ketu") and any((row["rashi_index"] + offset - 2) % 12 + 1 == active
                                                     for offset in ASPECTS.get(name, (7,)))]
    return {"anchor": anchor, "house": house, "sign": active, "occupants": occupants,
            "aspects": aspects, "lord": lord, "lord_sign": positions[lord]["rashi_index"]}


def _slow(day: date, natal_moon: int) -> list[dict]:
    where = transits(day)
    return [{"planet": name, "sign": where[name], "house_from_moon": (where[name] - natal_moon) % 12 + 1,
             "traditional_support": (where[name] - natal_moon) % 12 + 1 in GOCHARA_GOOD[name]}
            for name in SLOW_PLANETS]


def calculate(chart: dict, details: dict | None, born: date, today: date) -> dict:
    """Ten birthday-to-birthday periods and one slow-planet sample per period."""
    if born > today or not 1 <= chart["ascendant"]["rashi_index"] <= 12:
        raise ValueError("birth date or chart is invalid")
    details = details or {}
    natal_moon = chart["positions"]["Moon"]["rashi_index"]
    natal_star = chart["panchanga_at_birth"]["nakshatra_index"]
    if not 1 <= natal_star <= 27:
        raise ValueError("birth Nakshatra is missing")
    active_year = today.year - (today < _birthday(born, today.year))
    current_star = _moon_star(today)
    periods = []
    for step in range(10):
        year = active_year + step
        start, end = _birthday(born, year), _birthday(born, year + 1)
        house = (year - born.year) % 12 + 1
        sample = start
        periods.append({"start": start.isoformat(), "end": end.isoformat(), "age": year - born.year,
                        "house": house, "topic": HOUSE_TOPICS[house - 1],
                        "rings": [_ring(chart, anchor, house) for anchor in RINGS],
                        "dasha_lord": _dasha_on(details, sample),
                        "slow_transits": _slow(sample, natal_moon)})
    tara_index = ((current_star - natal_star) % 27) % 9
    return {"status": "ok", "as_of": today.isoformat(), "birth_star": natal_star,
            "today_moon_star": current_star, "tara": {"index": tara_index + 1, "name": TARAS[tara_index]},
            "sudarshana": periods,
            "conventions": {"sudarshana": "Birthday year: first year house 1, then one house per birthday; February 29 uses February 28 in other years; whole-sign natal anchors.",
                            "chakra": "27-star Navatara from birth Moon plus annual Jupiter, Saturn, Rahu and Ketu sign samples at 06:00 India time; not 28-star Sarvatobhadra Vedha, Kota or Trishula. Annual samples do not describe every day."}}

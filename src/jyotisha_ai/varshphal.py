"""Varshphal (Tajik annual chart) and Prashna (chart for the moment a question is asked).

Varshphal: the moment the Sun returns to its exact birth sidereal longitude in a chosen year, cast for the
birth place, with the Muntha (Lagna sign moved one sign per completed year). Sign-level, experimental.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import astronomy

from jyotisha_ai.ayanamsha import TRUE_METHOD_ID, true_lahiri_for_utc
from jyotisha_ai.chart import calculate_chart
from jyotisha_ai.kundli_details import kundli_details

SIGN_LORDS = ("Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter")
SUN_DEGREES_PER_DAY = 0.9856


def _sun_sidereal(moment: datetime) -> float:
    utc = moment.astimezone(timezone.utc)
    time = astronomy.Time.Make(utc.year, utc.month, utc.day, utc.hour, utc.minute, utc.second + utc.microsecond / 1e6)
    tropical = astronomy.Ecliptic(astronomy.GeoVector(astronomy.Body.Sun, time, True)).elon
    ayanamsha, _ = true_lahiri_for_utc(utc)
    return (tropical - ayanamsha) % 360.0


def solar_return(natal_sun: float, near: datetime) -> datetime:
    """The UTC moment near ``near`` when the Sun's sidereal longitude equals ``natal_sun`` (to well under a minute)."""
    moment = near.astimezone(timezone.utc)
    for _ in range(8):
        gap = (natal_sun - _sun_sidereal(moment) + 540.0) % 360.0 - 180.0
        if abs(gap) < 1e-6:
            break
        moment += timedelta(days=gap / SUN_DEGREES_PER_DAY)
    return moment


def _summary(details: dict) -> dict:
    return {name: {"rashi_index": row["rashi_index"], "whole_sign_bhava": row["whole_sign_bhava"], "retrograde": bool(row.get("retrograde")),
                   "degree_in_sign": round(row["degree_in_sign"], 2)} for name, row in details["planets"].items()}


def varshphal(natal_chart: dict, birth: datetime, year: int, latitude: float, longitude: float, zone) -> dict:
    """Annual chart for the year that starts on the birthday in ``year``."""
    if not birth.year < year <= 2099:
        raise ValueError("year must be after the birth year and at most 2099")
    try:
        near = birth.replace(year=year)
    except ValueError:  # 29 February
        near = birth.replace(year=year, day=28)
    moment = solar_return(float(natal_chart["positions"]["Sun"]["sidereal_longitude"]), near).astimezone(zone)
    ayanamsha, _ = true_lahiri_for_utc(moment)
    chart = calculate_chart(moment, latitude, longitude, ayanamsha, TRUE_METHOD_ID)
    details = kundli_details(chart, moment)
    age = year - birth.year
    natal_lagna = int(natal_chart["ascendant"]["rashi_index"])
    lagna = int(chart["ascendant"]["rashi_index"])
    muntha = (natal_lagna - 1 + age) % 12 + 1
    return {
        "year": year,
        "age": age,
        "moment_local": moment.replace(tzinfo=None).isoformat(timespec="minutes"),
        "lagna": {"rashi_index": lagna, "lord": SIGN_LORDS[lagna - 1]},
        "planets": _summary(details),
        "muntha": {"rashi_index": muntha, "house": (muntha - lagna) % 12 + 1, "lord": SIGN_LORDS[muntha - 1]},
        "weekday_index_sunday_first": (moment.weekday() + 1) % 7 + 1,
        "conventions": "Sun's sidereal (true Lahiri) return; cast for the birth place; whole-sign houses; Muntha moves one sign a year",
    }


def prashna(moment: datetime, latitude: float, longitude: float) -> dict:
    """Chart for the moment of the question."""
    ayanamsha, _ = true_lahiri_for_utc(moment)
    chart = calculate_chart(moment, latitude, longitude, ayanamsha, TRUE_METHOD_ID)
    details = kundli_details(chart, moment)
    lagna = int(chart["ascendant"]["rashi_index"])
    return {
        "moment_local": moment.replace(tzinfo=None).isoformat(timespec="minutes"),
        "lagna": {"rashi_index": lagna, "lord": SIGN_LORDS[lagna - 1], "degree_in_sign": round(details["lagna"]["degree_in_sign"], 2)},
        "planets": _summary(details),
        "moon": {"nakshatra_index": details["planets"]["Moon"]["nakshatra_index"], "tithi_index": chart["panchanga_at_birth"]["tithi_index"]},
        "conventions": "chart for the moment the question was asked; whole-sign houses; true Lahiri",
    }

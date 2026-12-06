"""Yearly horoscope transits: the sidereal signs of Jupiter, Saturn and Rahu through one calendar year.

Location-independent. Signs are sampled every two days at 00:00 UTC, so change dates are within about two days.
"""

from __future__ import annotations

from datetime import date, timedelta
from functools import lru_cache

import astronomy

from jyotisha_ai.ayanamsha import mean_lahiri_degrees
from jyotisha_ai.kundli_details import mean_node_longitude

STEP_DAYS = 2


def _sign(body: str, day: date) -> int:
    moment = astronomy.Time.Make(day.year, day.month, day.day, 0, 0, 0)
    ayanamsha = mean_lahiri_degrees(moment.tt + 2451545.0)
    if body == "Rahu":
        tropical = mean_node_longitude(moment.tt)
    else:
        tropical = astronomy.Ecliptic(astronomy.GeoVector(getattr(astronomy.Body, body), moment, True)).elon
    return int(((tropical - ayanamsha) % 360.0) // 30.0) + 1


@lru_cache(maxsize=32)
def year_transits(year: int) -> dict:
    if type(year) is not int or not 1971 <= year <= 2099:
        raise ValueError("year must be 1971..2099")
    start, end = date(year, 1, 1), date(year, 12, 31)
    result = {}
    for body in ("Jupiter", "Saturn", "Rahu"):
        runs: list[dict] = []
        day = start
        while day <= end:
            sign = _sign(body, day)
            if runs and runs[-1]["sign"] == sign:
                runs[-1]["end"] = day.isoformat()
            else:
                runs.append({"sign": sign, "start": day.isoformat(), "end": day.isoformat()})
            day += timedelta(days=STEP_DAYS)
        runs[-1]["end"] = end.isoformat()
        for earlier, later in zip(runs, runs[1:]):  # close the sampling gap
            earlier["end"] = (date.fromisoformat(later["start"]) - timedelta(days=1)).isoformat()
        result[body] = runs
    return {"year": year, "transits": result, "conventions": "sidereal (Lahiri) signs; Rahu mean node; dates within about two days"}

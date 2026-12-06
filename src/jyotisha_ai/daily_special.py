"""Deterministic daily spiritual-guide tags derived from the calculated Panchang.

This module deliberately returns content keys instead of prose.  The client owns
the translated, reviewed wording while the server owns the date/location based
classification.  Nothing here is a personal prediction.
"""

from __future__ import annotations

from datetime import date


WEEKDAY_GUIDES = (
    ("monday_shiva", "shiva", 1, "nishita_muhurta"),
    ("tuesday_hanuman", "hanuman", 2, "brahma_muhurta"),
    ("wednesday_ganesha", "ganesha", 3, "brahma_muhurta"),
    ("thursday_vishnu", "vishnu", 4, "brahma_muhurta"),
    ("friday_lakshmi", "lakshmi", 5, "sayahna_sandhya"),
    ("saturday_shani", "shani", 6, "sayahna_sandhya"),
    ("sunday_surya", "surya", 0, "sunrise"),
)


def _has_tithi(tithi_rows: list[dict], *indices: int) -> bool:
    return any(row.get("index") in indices for row in tithi_rows)


def daily_special(
    selected: date,
    lunar_month: int | None,
    next_week_lunar_month: int | None,
    tithi_rows: list[dict],
    timings: dict,
) -> dict:
    """Return the guide classification for one local civil date.

    ``mantra_index`` uses the app's existing Sunday..Saturday mantra table.
    ``action_keys`` are translated on the client and intentionally describe
    optional, low-risk traditional practices.
    """

    masik_shivaratri = _has_tithi(tithi_rows, 29)
    last_karthika_monday = selected.weekday() == 0 and lunar_month == 8 and next_week_lunar_month != 8

    if masik_shivaratri and last_karthika_monday:
        key, deity, mantra_index, timing, actions = (
            "karthika_last_monday_masik_shivaratri", "shiva", 1, "nishita_muhurta",
            ["water_abhishekam", "light_lamp", "chant_108", "sattvic_or_fast", "night_meditation"],
        )
    elif masik_shivaratri:
        key, deity, mantra_index, timing, actions = (
            "masik_shivaratri", "shiva", 1, "nishita_muhurta",
            ["water_abhishekam", "light_lamp", "chant_108", "sattvic_or_fast", "night_meditation"],
        )
    elif _has_tithi(tithi_rows, 13, 28):
        key, deity, mantra_index, timing, actions = (
            "pradosham", "shiva", 1, "sayahna_sandhya",
            ["light_lamp", "chant_108", "quiet_prayer"],
        )
    elif _has_tithi(tithi_rows, 11, 26):
        key, deity, mantra_index, timing, actions = (
            "ekadashi", "vishnu", 4, "brahma_muhurta",
            ["chant_108", "sattvic_or_fast", "charity"],
        )
    elif _has_tithi(tithi_rows, 15):
        key, deity, mantra_index, timing, actions = (
            "purnima", "vishnu", 4, "sayahna_sandhya",
            ["light_lamp", "chant_108", "charity"],
        )
    elif _has_tithi(tithi_rows, 30):
        key, deity, mantra_index, timing, actions = (
            "amavasya", "shiva", 1, "sayahna_sandhya",
            ["light_lamp", "quiet_prayer", "charity"],
        )
    else:
        key, deity, mantra_index, timing = WEEKDAY_GUIDES[selected.weekday()]
        actions = ["light_lamp", "chant_108", "kind_action"]

    window = timings.get(timing)
    if timing == "sunrise":
        window = None
    return {
        "key": key,
        "is_special": key in {
            "karthika_last_monday_masik_shivaratri", "masik_shivaratri", "pradosham", "ekadashi", "purnima", "amavasya",
        },
        "deity": deity,
        "mantra_index": mantra_index,
        "chant_count": 108,
        "timing_key": timing,
        "timing": window,
        "action_keys": actions,
        "source": "calculated_panchang",
    }

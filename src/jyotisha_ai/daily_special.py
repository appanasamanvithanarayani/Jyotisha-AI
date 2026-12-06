"""Deterministic daily spiritual-guide tags derived from the calculated Panchang.

This module deliberately returns content keys instead of prose.  The client owns
the translated, reviewed wording while the server owns the date/location based
classification.  Nothing here is a personal prediction.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta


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


def _tithi_during(tithi_rows: list[dict], window: list[str] | None, *indices: int) -> bool:
    """Return whether one of ``indices`` is present at the middle of a muhurta.

    A Panchang response covers sunrise to the next sunrise.  Looking for a
    tithi anywhere in that span is not enough for night observances: a tithi
    that starts after midnight belongs to the following civil night's vrata.
    """
    if not window or len(window) != 2:
        return False
    try:
        beginning, end = (datetime.fromisoformat(value) for value in window)
    except (TypeError, ValueError):
        return False
    middle = beginning + (end - beginning) / 2
    for row in tithi_rows:
        if row.get("index") not in indices:
            continue
        try:
            starts = datetime.fromisoformat(row["starts_at"]) if row.get("starts_at") else None
            ends = datetime.fromisoformat(row["ends_at"]) if row.get("ends_at") else None
        except (TypeError, ValueError):
            continue
        if (starts is None or starts <= middle) and (ends is None or middle < ends):
            return True
        # A short Tithi can fall wholly between two of these muhurtas; it then belongs to this
        # date, whose window is the first one after it ends.
        if starts is not None and ends is not None and middle - timedelta(days=1) < starts and ends <= middle:
            return True
    return False


# Ekadashi names by amanta month (1=Chaitra .. 12=Phalguna).  Shukla Ekadashi takes the
# month's own name; the Krishna Ekadashi of an amanta month is the next purnimanta month's.
SHUKLA_EKADASHI = {1: "kamada", 2: "mohini", 3: "nirjala", 4: "devshayani", 5: "shravana_putrada", 6: "parivartini",
                   7: "papankusha", 8: "prabodhini", 9: "mokshada", 10: "pausha_putrada", 11: "jaya", 12: "amalaki"}
KRISHNA_EKADASHI = {1: "varuthini", 2: "apara", 3: "yogini", 4: "kamika", 5: "aja", 6: "indira",
                    7: "rama", 8: "utpanna", 9: "saphala", 10: "shattila", 11: "vijaya", 12: "papamochani"}
SIGN_DHANU = 9
SPECIAL_KEYS = frozenset({
    "karthika_last_monday_masik_shivaratri", "masik_shivaratri", "vaikunta_ekadashi", "ekadashi", "kshirabdhi_dwadashi",
    "pradosham", "kalabhairava_jayanti", "datta_jayanti", "subrahmanya_shashthi", "naga_chaturthi", "purnima", "amavasya",
    "sankashti_chaturthi", "kalashtami", "karthika_monday",
})
# key: (deity, mantra index, timing, actions, offerings, things to avoid)
GUIDES = {
    "karthika_last_monday_masik_shivaratri": ("shiva", 1, "nishita_muhurta",
        ["water_abhishekam", "light_lamp", "chant_108", "sattvic_or_fast", "night_meditation"], ["bilva", "milk_water"], ["avoid_nonveg", "avoid_quarrel", "avoid_tulsi_shiva"]),
    "masik_shivaratri": ("shiva", 1, "nishita_muhurta",
        ["water_abhishekam", "light_lamp", "chant_108", "sattvic_or_fast", "night_meditation"], ["bilva", "milk_water"], ["avoid_nonveg", "avoid_quarrel", "avoid_tulsi_shiva"]),
    "vaikunta_ekadashi": ("vishnu", 4, "brahma_muhurta",
        ["uttara_dwara", "chant_108", "sattvic_or_fast", "vishnu_sahasranama", "charity"], ["tulsi", "fruits"], ["avoid_rice", "avoid_nonveg", "avoid_day_sleep"]),
    "ekadashi": ("vishnu", 4, "brahma_muhurta",
        ["chant_108", "sattvic_or_fast", "vishnu_sahasranama", "charity"], ["tulsi", "fruits"], ["avoid_rice", "avoid_nonveg", "avoid_quarrel"]),
    "kshirabdhi_dwadashi": ("vishnu", 4, "sayahna_sandhya",
        ["tulsi_amla_puja", "light_lamp", "chant_108", "charity"], ["tulsi", "amla_lamp"], ["avoid_nonveg", "avoid_quarrel"]),
    "pradosham": ("shiva", 1, "sayahna_sandhya",
        ["light_lamp", "water_abhishekam", "chant_108", "quiet_prayer"], ["bilva", "milk_water"], ["avoid_quarrel", "avoid_tulsi_shiva"]),
    "kalabhairava_jayanti": ("shiva", 1, "nishita_muhurta",
        ["light_lamp", "chant_108", "feed_dogs", "night_meditation"], ["mustard_lamp"], ["avoid_harm_animals", "avoid_nonveg", "avoid_quarrel"]),
    "datta_jayanti": ("vishnu", 4, "sayahna_sandhya",
        ["light_lamp", "chant_108", "charity", "quiet_prayer"], ["fruits"], ["avoid_nonveg", "avoid_quarrel"]),
    "subrahmanya_shashthi": ("shiva", 1, "brahma_muhurta",
        ["light_lamp", "chant_108", "sattvic_or_fast", "charity"], ["milk_water"], ["avoid_nonveg", "avoid_harm_animals"]),
    "naga_chaturthi": ("shiva", 1, "brahma_muhurta",
        ["anthill_milk", "light_lamp", "quiet_prayer"], ["milk_water"], ["avoid_digging", "avoid_harm_animals"]),
    "purnima": ("vishnu", 4, "sayahna_sandhya",
        ["light_lamp", "chant_108", "satyanarayana", "charity"], ["fruits"], ["avoid_nonveg", "avoid_quarrel"]),
    "amavasya": ("shiva", 1, "sayahna_sandhya",
        ["ancestors_tarpana", "light_lamp", "quiet_prayer", "charity"], ["sesame"], ["avoid_new_start", "avoid_nonveg"]),
    "sankashti_chaturthi": ("ganesha", 3, "sayahna_sandhya",
        ["chant_108", "sattvic_or_fast", "moon_darshan", "light_lamp"], ["durva", "modak"], ["avoid_tulsi_ganesha", "avoid_quarrel"]),
    "kalashtami": ("shiva", 1, "nishita_muhurta",
        ["light_lamp", "chant_108", "feed_dogs"], ["mustard_lamp"], ["avoid_harm_animals", "avoid_quarrel"]),
    "karthika_monday": ("shiva", 1, "sayahna_sandhya",
        ["water_abhishekam", "light_lamp", "chant_108", "sattvic_or_fast"], ["bilva", "milk_water"], ["avoid_nonveg", "avoid_tulsi_shiva"]),
}


def _at_sunrise(tithi_rows: list[dict], *indices: int) -> bool:
    """The Tithi that holds at sunrise, or one that begins and ends before the next sunrise (kshaya)."""
    if not tithi_rows:
        return False
    if tithi_rows[0].get("index") in indices:
        return True
    return any(row.get("index") in indices for row in tithi_rows[1:-1])


def daily_special(
    selected: date,
    lunar_month: int | None,
    next_week_lunar_month: int | None,
    tithi_rows: list[dict],
    timings: dict,
    sun_sign: int | None = None,
) -> dict:
    """Return the guide classification for one local civil date.

    ``mantra_index`` uses the app's existing Sunday..Saturday mantra table.
    ``action_keys``, ``offer_keys`` and ``avoid_keys`` are translated on the
    client and intentionally describe optional, low-risk traditional practices.
    ``also_keys`` lists further observances that fall on the same day.
    """

    # Masik Shivaratri belongs to the civil night whose Nishita falls in
    # Krishna Chaturdashi, not the previous date merely because Chaturdashi
    # begins between midnight and sunrise.
    masik_shivaratri = _tithi_during(tithi_rows, timings.get("nishita_muhurta"), 29)
    karthika_monday = selected.weekday() == 0 and lunar_month == 8
    last_karthika_monday = karthika_monday and next_week_lunar_month != 8
    shukla_ekadashi, krishna_ekadashi = _at_sunrise(tithi_rows, 11), _at_sunrise(tithi_rows, 26)
    ekadashi_name = (SHUKLA_EKADASHI.get(lunar_month) if shukla_ekadashi
                     else KRISHNA_EKADASHI.get(lunar_month) if krishna_ekadashi else None)

    found = []   # every observance of the day, most important first
    if masik_shivaratri and last_karthika_monday:
        found.append("karthika_last_monday_masik_shivaratri")
    elif masik_shivaratri:
        found.append("masik_shivaratri")
    if lunar_month == 8 and _at_sunrise(tithi_rows, 12):
        found.append("kshirabdhi_dwadashi")
    if shukla_ekadashi and sun_sign == SIGN_DHANU:
        found.append("vaikunta_ekadashi")
    elif shukla_ekadashi or krishna_ekadashi:
        found.append("ekadashi")
    if _tithi_during(tithi_rows, timings.get("sayahna_sandhya"), 13, 28):
        found.append("pradosham")
    if lunar_month == 8 and _tithi_during(tithi_rows, timings.get("nishita_muhurta"), 23):
        found.append("kalabhairava_jayanti")
    elif _tithi_during(tithi_rows, timings.get("nishita_muhurta"), 23):
        found.append("kalashtami")
    if lunar_month == 9 and _tithi_during(tithi_rows, timings.get("sayahna_sandhya"), 15):
        found.append("datta_jayanti")
    if lunar_month == 9 and _at_sunrise(tithi_rows, 6):
        found.append("subrahmanya_shashthi")
    if lunar_month == 8 and _at_sunrise(tithi_rows, 4):
        found.append("naga_chaturthi")
    if _at_sunrise(tithi_rows, 15) and "datta_jayanti" not in found:
        found.append("purnima")
    if _at_sunrise(tithi_rows, 30):
        found.append("amavasya")
    if _tithi_during(tithi_rows, timings.get("sayahna_sandhya"), 19):
        found.append("sankashti_chaturthi")
    if karthika_monday and "karthika_last_monday_masik_shivaratri" not in found:
        found.append("karthika_monday")

    if found:
        key = found[0]
        deity, mantra_index, timing, actions, offers, avoid = GUIDES[key]
    else:
        key, deity, mantra_index, timing = WEEKDAY_GUIDES[selected.weekday()]
        actions, offers, avoid = ["light_lamp", "chant_108", "kind_action"], [], []

    window = timings.get(timing)
    if timing == "sunrise":
        window = None
    return {
        "key": key,
        "is_special": key in SPECIAL_KEYS,
        "name_key": ekadashi_name if key in {"ekadashi", "vaikunta_ekadashi"} else None,
        "also_keys": found[1:],
        "deity": deity,
        "mantra_index": mantra_index,
        "chant_count": 108,
        "timing_key": timing,
        "timing": window,
        "action_keys": actions,
        "offer_keys": offers,
        "avoid_keys": avoid,
        "source": "calculated_panchang",
    }

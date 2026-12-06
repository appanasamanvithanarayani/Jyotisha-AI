from datetime import date

from jyotisha_ai.daily_special import daily_special


TIMINGS = {
    "brahma_muhurta": ["2026-12-07T04:55", "2026-12-07T05:43"],
    "sayahna_sandhya": ["2026-12-07T17:52", "2026-12-07T18:41"],
    "nishita_muhurta": ["2026-12-07T23:48", "2026-12-08T00:37"],
}


def test_last_karthika_monday_and_masik_shivaratri_get_the_combined_guide():
    guide = daily_special(date(2026, 12, 7), 8, 9, [{
        "index": 29, "starts_at": "2026-12-07T06:29", "ends_at": "2026-12-08T04:13",
    }], TIMINGS)

    assert guide["key"] == "karthika_last_monday_masik_shivaratri"
    assert guide["is_special"] is True
    assert guide["deity"] == "shiva"
    assert guide["mantra_index"] == 1
    assert guide["chant_count"] == 108
    assert guide["timing"] == TIMINGS["nishita_muhurta"]
    assert guide["action_keys"] == [
        "water_abhishekam", "light_lamp", "chant_108", "sattvic_or_fast", "night_meditation",
    ]


def test_masik_shivaratri_does_not_require_karthika_or_monday():
    guide = daily_special(date(2026, 7, 13), 4, 4, [{
        "index": 29, "starts_at": "2026-12-07T06:29", "ends_at": "2026-12-08T04:13",
    }], TIMINGS)
    assert guide["key"] == "masik_shivaratri"
    assert guide["timing_key"] == "nishita_muhurta"


def test_chaturdashi_after_midnight_does_not_mark_the_previous_day_as_shivaratri():
    timings = {
        **TIMINGS,
        "sayahna_sandhya": ["2026-12-06T17:52", "2026-12-06T18:41"],
        "nishita_muhurta": ["2026-12-06T23:45", "2026-12-07T00:36"],
    }
    guide = daily_special(date(2026, 12, 6), 8, 9, [
        {"index": 28, "starts_at": "2026-12-06T06:29", "ends_at": "2026-12-07T02:22"},
        {"index": 29, "starts_at": "2026-12-07T02:22", "ends_at": "2026-12-07T06:29"},
    ], timings)

    assert guide["key"] == "pradosham"
    assert guide["timing_key"] == "sayahna_sandhya"


def test_an_ordinary_day_still_has_a_daily_guide_without_claiming_a_festival():
    guide = daily_special(date(2026, 12, 9), 9, 9, [{"index": 2}], TIMINGS)  # Wednesday
    assert guide["key"] == "wednesday_ganesha"
    assert guide["is_special"] is False
    assert guide["mantra_index"] == 3
    assert guide["source"] == "calculated_panchang"

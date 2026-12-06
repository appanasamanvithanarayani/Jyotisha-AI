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


def test_ekadashi_is_named_by_lunar_month_and_paksha():
    guide = daily_special(date(2026, 12, 4), 8, 8, [
        {"index": 26, "starts_at": "2026-12-03T23:04", "ends_at": "2026-12-04T23:50"},
        {"index": 27, "starts_at": "2026-12-04T23:50", "ends_at": "2026-12-06T01:00"},
    ], TIMINGS)
    assert guide["key"] == "ekadashi" and guide["name_key"] == "utpanna"
    assert "avoid_rice" in guide["avoid_keys"] and "tulsi" in guide["offer_keys"]


def test_shukla_ekadashi_in_dhanurmasa_is_vaikunta_ekadashi():
    guide = daily_special(date(2026, 12, 20), 9, 9, [{"index": 11, "starts_at": "2026-12-19T22:00", "ends_at": "2026-12-20T23:00"},
                                                      {"index": 12, "starts_at": "2026-12-20T23:00", "ends_at": "2026-12-22T00:00"}],
                          TIMINGS, sun_sign=9)
    assert guide["key"] == "vaikunta_ekadashi" and guide["name_key"] == "mokshada"
    assert "uttara_dwara" in guide["action_keys"]


def test_kshirabdhi_dwadashi_leads_and_names_the_same_day_ekadashi():
    guide = daily_special(date(2026, 11, 21), 8, 8, [
        {"index": 11, "starts_at": "2026-11-20T09:00", "ends_at": "2026-11-21T08:00"},
        {"index": 12, "starts_at": "2026-11-21T08:00", "ends_at": "2026-11-22T05:30"},
        {"index": 13, "starts_at": "2026-11-22T05:30", "ends_at": "2026-11-23T03:00"},
    ], TIMINGS)
    assert guide["key"] == "kshirabdhi_dwadashi"
    assert guide["also_keys"] == ["ekadashi"]


def test_a_tithi_between_two_nights_belongs_to_the_next_night():
    timings = {**TIMINGS, "nishita_muhurta": ["2026-12-01T23:40", "2026-12-02T00:31"]}
    guide = daily_special(date(2026, 12, 1), 8, 8, [
        {"index": 23, "starts_at": "2026-12-01T00:12", "ends_at": "2026-12-01T23:14"},
        {"index": 24, "starts_at": "2026-12-01T23:14", "ends_at": "2026-12-02T22:52"},
    ], timings)
    assert guide["key"] == "kalabhairava_jayanti"
    assert "feed_dogs" in guide["action_keys"]


def test_karthika_mondays_are_special_days():
    guide = daily_special(date(2026, 11, 16), 8, 8, [{"index": 7}], TIMINGS)
    assert guide["key"] == "karthika_monday" and guide["is_special"] is True

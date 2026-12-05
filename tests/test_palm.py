"""Palm reading: checking the photo, the AI's vision reading (stubbed), 'not a palm', and that the photo is not kept."""

import base64
import json

import pytest

from jyotisha_ai import palm
from tests.test_webapp import local_server, request  # noqa: F401 - pytest fixture reused

JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 4000
PHOTO = "data:image/jpeg;base64," + base64.b64encode(JPEG).decode()
TEXT = "Your line is long and clear, a sign of warmth and a caring heart that people trust easily. " * 1
GOOD = {"palm": True, "heart": TEXT, "head": TEXT, "life": TEXT, "fate": TEXT, "summary": TEXT + TEXT}
REQUEST = {"hand": "right", "language": "te", "image": PHOTO}


@pytest.fixture
def ai(monkeypatch):
    calls = []

    def complete(system, prompt, **kwargs):
        calls.append((system, prompt, kwargs))
        return json.dumps(GOOD)

    monkeypatch.setattr(palm.assistant, "complete", complete)
    monkeypatch.setattr(palm.assistant, "available", lambda: True)
    return calls


def test_photo_checks():
    for change in ({"hand": "both"}, {"language": "xx"}, {"image": "not a photo"},
                   {"image": "data:image/gif;base64," + base64.b64encode(JPEG).decode()},
                   {"image": "data:image/jpeg;base64,!!!"},
                   {"image": "data:image/jpeg;base64," + base64.b64encode(b"\xff\xd8\xff").decode()},           # too small
                   {"image": "data:image/jpeg;base64," + base64.b64encode(b"\x00" * 5000).decode()},          # not a JPEG
                   {"image": "data:image/jpeg;base64," + base64.b64encode(b"\xff\xd8\xff" + b"\x00" * 700_000).decode()}):
        with pytest.raises(ValueError):
            palm.check_request({**REQUEST, **change})
    assert palm.check_request(REQUEST)[:3] == ("right", "te", "image/jpeg")


def test_the_photo_goes_to_the_ai_and_the_reading_comes_back_in_the_language(ai, tmp_path):
    result = palm.reading(REQUEST)
    assert result["status"] == "ok" and set(result["reading"]) == {"heart", "head", "life", "fate", "summary", "points", "short"}
    assert result["reading"]["points"] == {}   # GOOD has no points: no overlay, but the reading itself still works
    system, prompt, kwargs = ai[0]
    assert "Telugu" in system and "right palm" in system and kwargs["image"] == ("image/jpeg", PHOTO.split(",", 1)[1])
    assert "never about how long one lives" in prompt


def test_line_points_are_kept_when_well_formed_and_dropped_line_by_line_otherwise(ai, monkeypatch):
    points = {
        "heart": [[0.2, 0.3], [0.5, 0.28], [0.8, 0.32]],              # good: kept
        "head": [[0.2, 0.5]],                                          # too short (needs 2..10): dropped
        "life": [[0.3, 0.9], [1.4, 0.5]],                               # out of 0..1 range: dropped
        "fate": [[0.5, 0.2], [0.5, 0.6]] + [[0.5, 1.0]] * 9,              # too many (more than 10): dropped
    }
    monkeypatch.setattr(palm.assistant, "complete", lambda *a, **k: json.dumps({**GOOD, "points": points}))
    result = palm.reading(REQUEST)
    assert result["reading"]["points"] == {"heart": [[0.2, 0.3], [0.5, 0.28], [0.8, 0.32]]}
    # a reply with no usable points, or a "points" that is not an object, never fails the reading itself
    for bad_points in ("not an object", [1, 2], None):
        monkeypatch.setattr(palm.assistant, "complete", lambda *a, **k: json.dumps({**GOOD, "points": bad_points}))
        assert palm.reading(REQUEST)["reading"]["points"] == {}


def test_not_a_palm_off_and_bad_replies(ai, monkeypatch):
    monkeypatch.setattr(palm.assistant, "complete", lambda *a, **k: json.dumps({"palm": False}))
    assert palm.reading(REQUEST) == {"status": "not_palm", "reading": None}
    monkeypatch.setattr(palm.assistant, "complete", lambda *a, **k: json.dumps({**GOOD, "life": "You will live to ninety and avoid accidents. " * 3}))
    assert palm.reading(REQUEST) == {"status": "unavailable", "reading": None}   # banned content is never shown
    monkeypatch.setenv("JYOTISHA_AI_PALM", "0")
    assert palm.reading(REQUEST) == {"status": "off", "reading": None}


def test_malformed_first_palm_reply_recovers_on_second_attempt(ai, monkeypatch):
    answers = iter(['{"palm": true}', json.dumps(GOOD)])
    monkeypatch.setattr(palm.assistant, "complete", lambda *a, **k: next(answers))
    assert palm.reading(REQUEST)["status"] == "ok"


def test_the_photo_is_not_written_anywhere(ai, tmp_path, monkeypatch):
    monkeypatch.setenv("JYOTISHA_DATA_DIR", str(tmp_path / "data"))
    palm.reading(REQUEST)
    assert not (tmp_path / "data").exists() or not any((tmp_path / "data").rglob("*"))


def test_endpoint_takes_a_real_size_photo_and_refuses_an_oversized_body(ai, local_server):
    big_jpeg = b"\xff\xd8\xff\xe0" + b"\x00" * 300_000                     # a resized phone photo is well under this
    body = json.dumps({"hand": "left", "language": "en", "image": "data:image/jpeg;base64," + base64.b64encode(big_jpeg).decode()})
    status, _, reply = request(local_server, "POST", "/api/palm", body, {"Content-Type": "application/json"})
    assert status == 200 and json.loads(reply)["status"] == "ok"
    too_big = json.dumps({"hand": "left", "language": "en", "image": "data:image/jpeg;base64," + "A" * 1_000_000})
    status, _, _ = request(local_server, "POST", "/api/palm", too_big, {"Content-Type": "application/json"})
    assert status == 413
    status, _, _ = request(local_server, "POST", "/api/tarot", "x" * 20_000, {"Content-Type": "application/json"})
    assert status == 413                                                    # other endpoints keep the small limit


def test_an_english_reply_to_a_telugu_reading_is_asked_again_in_telugu(ai, monkeypatch):
    telugu = "మీ హృదయ రేఖ పొడవుగా స్పష్టంగా ఉంది, ఇది ప్రేమ, దయ, నమ్మకమైన స్వభావాన్ని సూచిస్తుంది. మీరు ఇతరులను బాగా అర్థం చేసుకుంటారు."
    replies = [json.dumps(GOOD), json.dumps({"palm": True, **{key: telugu for key in ("heart", "head", "life", "fate")}, "summary": telugu + " " + telugu})]
    prompts = []

    def complete(system, prompt, **kwargs):
        prompts.append(prompt)
        return replies[min(len(prompts), 2) - 1]

    monkeypatch.setattr(palm.assistant, "complete", complete)
    result = palm.reading(REQUEST)
    assert len(prompts) == 2 and "Telugu script only" in prompts[1]
    assert result["status"] == "ok" and result["reading"]["heart"] == telugu
    assert palm.reading({**REQUEST, "language": "en"})["status"] == "ok" and len(prompts) == 3   # English is asked once


def test_in_language():
    assert palm.assistant.in_language("మీ హృదయ రేఖ", "te") and not palm.assistant.in_language("Your heart line", "te")
    assert palm.assistant.in_language("Your heart line", "en") and palm.assistant.in_language("आपकी रेखा", "hi")


def test_the_paid_extras_mounts_and_remedies_are_kept_when_clean(ai, monkeypatch):
    remedies = ["Light a lamp for Lord Shiva on Mondays and sit quietly for a few minutes.", "Wear something white on Mondays.", "short",
                "Give water to birds every morning; small kindness steadies the heart line's restlessness.", "Buy a costly gemstone for luck.", "Extra fifth remedy that is long enough."]
    monkeypatch.setattr(palm.assistant, "complete", lambda *a, **k: json.dumps({**GOOD, "mounts": TEXT, "remedies": remedies}))
    found = palm.reading(REQUEST)["reading"]
    assert found["mounts"] == TEXT.strip()
    assert found["remedies"] == [remedies[0], remedies[1], remedies[3], remedies[5]]   # too short and the gemstone dropped, at most 4
    monkeypatch.setattr(palm.assistant, "complete", lambda *a, **k: json.dumps({**GOOD, "mounts": 7, "remedies": "not a list"}))
    found = palm.reading(REQUEST)["reading"]
    assert "mounts" not in found and "remedies" not in found        # odd extras never fail the reading itself


def test_short_versions_for_the_free_view_and_detailed_for_the_paid(ai, monkeypatch):
    short = {key: "A warm heart. You care deeply for the people around you. You open up slowly but stay loyal." for key in ("heart", "head", "life", "fate", "summary")}
    monkeypatch.setattr(palm.assistant, "complete", lambda *a, **k: json.dumps({**GOOD, "short": short}))
    found = palm.reading(REQUEST)["reading"]
    assert found["short"] == short and found["heart"] == TEXT.strip()
    detailed = "First sentence about the line. Second sentence about it. Third sentence with advice. Fourth one, only in the paid view."
    monkeypatch.setattr(palm.assistant, "complete", lambda *a, **k: json.dumps({**GOOD, "heart": detailed}))     # no short versions given
    found = palm.reading(REQUEST)["reading"]
    assert found["short"]["heart"] == "First sentence about the line. Second sentence about it. Third sentence with advice."
    two_lines = {**short, "heart": "Only two sentences here, which is too short. The free view needs three."}
    monkeypatch.setattr(palm.assistant, "complete", lambda *a, **k: json.dumps({**GOOD, "heart": detailed, "short": two_lines}))
    assert palm.reading(REQUEST)["reading"]["short"]["heart"].count(".") == 3   # fewer than three: the first three of the detailed text


def test_lines_are_drawn_on_the_photo_by_black_forest_labs_only(monkeypatch):
    monkeypatch.setattr(palm.assistant, "available", lambda: True)
    monkeypatch.setattr(palm.assistant, "image_provider", lambda: "gemini")
    assert palm.draw_lines(REQUEST) == {"status": "off", "image": None}            # never Gemini for the lines
    seen = {}

    def edit(prompt, image, timeout=90.0):
        seen.update(prompt=prompt, image=image)
        return "image/jpeg", "RURJVEVE"

    monkeypatch.setattr(palm.assistant, "image_provider", lambda: "bfl")
    monkeypatch.setattr(palm.assistant, "edit_image", edit)
    assert palm.draw_lines(REQUEST) == {"status": "ok", "image": "data:image/jpeg;base64,RURJVEVE"}
    assert seen["image"] == ("image/jpeg", PHOTO.split(",", 1)[1]) and "right palm" in seen["prompt"] and "pink" in seen["prompt"]
    monkeypatch.setattr(palm.assistant, "edit_image", lambda *a, **k: None)
    assert palm.draw_lines(REQUEST)["status"] == "unavailable"


def test_a_failed_drawing_never_echoes_the_photo(monkeypatch):
    monkeypatch.setattr(palm.assistant, "available", lambda: True)
    monkeypatch.setattr(palm.assistant, "image_provider", lambda: "bfl")

    def refuse(*args, **kwargs):
        palm.assistant.LAST_ERROR["text"] = "model x answered HTTP 422: [{'loc': ['body', 'input_image'], 'input': '/9j/4AAQSkZJRg', 'msg': 'no'}]"
        return None

    monkeypatch.setattr(palm.assistant, "edit_image", refuse)
    detail = palm.draw_lines(REQUEST)["detail"]
    assert "HTTP 422" in detail and "/9j/" not in detail

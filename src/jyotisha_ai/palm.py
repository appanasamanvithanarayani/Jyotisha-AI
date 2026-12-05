"""Palm reading: a photo of the user's palm is read by the AI (vision) and explained in the user's language.

The photo is used only for this one request and is never stored (not on disk, not in logs). The AI first checks that
the picture really shows an open palm; if not, the app asks for a clearer photo. Traditional palmistry is described as
guidance for reflection, never as certainty.
"""

from __future__ import annotations

import base64
import binascii
import re

from jyotisha_ai import assistant, settings_store as store
from jyotisha_ai.daily_nudges import BANNED, _parse

MAX_IMAGE_BYTES = 650_000          # after base64 decoding; the app sends a resized JPEG well under this
LINES = ("heart", "head", "life", "fate")
MIN_CHARS, MAX_CHARS = 50, 1400
SHORT_MIN, SHORT_MAX = 60, 800
SHORT_SENTENCES = 3   # the free view shows at least three sentences per section
LINES_PROMPT = (
    "Edit this photo of a person's open {hand} palm by ONLY adding thin, bright coloured lines on top of the real "
    "creases that are already visible: the heart line in bright pink, the head line in bright blue, the life line in "
    "bright green, and the fate line in bright yellow (only if a fate line is visible). Trace each crease exactly where "
    "it runs in this photo. Do not redraw, smooth, retouch, restyle, reshape or re-generate the hand: the hand, skin, "
    "fingers, nails, background, framing, size, colours and lighting must stay pixel-for-pixel the same as the "
    "original photo. Do not add text, labels, symbols, jewellery or anything else."
)
SYSTEM = (
    "You are a warm, experienced palm reader (hast rekha) in a popular Indian astrology app. You look at a photo of the "
    "reader's {hand} palm and explain it in {language}, simply and kindly, addressing the reader as 'you'. Use "
    "traditional palmistry: the heart line, head line, life line and fate line, and the mounts if visible. Describe "
    "what you can actually see (length, depth, curve, branches) and what it traditionally suggests. Be encouraging and "
    "balanced. Never predict death, the length of life, illness, accidents or exact ages or dates; never mention "
    "guarantees, gemstones, money requests, paid rituals, links or contact details. Reply with JSON only."
)
PROMPT = (
    "First decide whether the photo clearly shows the inside of an open human hand (a palm). If it does not, reply "
    "{{\"palm\": false}}. If it does, reply with a JSON object with \"palm\": true and these keys, each a detailed "
    "reading of 90 to 150 words in {language}: \"heart\" (heart line: love, emotions and relationships), \"head\" (head "
    "line: thinking, decisions and career style), \"life\" (life line: energy and vitality; never about how long one "
    "lives), \"fate\" (fate line: work and life path; if faint or absent, say so gently), \"summary\" (100 to 160 "
    "words: overall nature, strengths and kind advice); a \"short\" object with the same five keys, each 3 or 4 "
    "sentences (40 to 70 words) in {language} giving the gist of that section; "
    "\"mounts\" (50 to 100 words: the mounts you can see, such as Venus, Jupiter, Saturn, Sun, Mercury and Moon, and what "
    "their fullness traditionally suggests), \"remedies\" (a list of 3 or 4 simple traditional remedies or daily "
    "practices, each 12 to 35 words, chosen for what you see in THIS palm: a prayer or mantra, a day of the week, a "
    "colour, a small habit or act of kindness; never gemstones, paid rituals or anything costly). "
    "Write every value in {language}, in the {language} script; do not write the values in English."
)
# Sent on a second try when the first reply came back in English instead of the user's language.
REMINDER = "\nIMPORTANT: your previous answer was in English. Write all the values in {language} script only."


def enabled() -> bool:
    return store.value("JYOTISHA_AI_PALM", "1") == "1" and assistant.available()


def check_request(payload: object) -> tuple[str, str, str, str]:
    """(hand, language, mime type, base64 data) or ValueError."""
    if not isinstance(payload, dict):
        raise ValueError("JSON object required")
    hand, language, image = payload.get("hand"), payload.get("language"), payload.get("image")
    if hand not in ("left", "right"):
        raise ValueError("hand must be left or right")
    if language not in assistant.LANGUAGES:
        raise ValueError("unsupported language")
    if not isinstance(image, str) or not image.startswith("data:image/"):
        raise ValueError("a photo is required")
    header, _, data = image.partition(",")
    mime = header[5:].split(";")[0]
    if mime not in ("image/jpeg", "image/png") or ";base64" not in header:
        raise ValueError("the photo must be a JPEG or PNG")
    try:
        raw = base64.b64decode(data, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise ValueError("the photo could not be read") from exc
    if not 1_000 <= len(raw) <= MAX_IMAGE_BYTES:
        raise ValueError("the photo is too small or too large")
    if not (raw[:3] == b"\xff\xd8\xff" if mime == "image/jpeg" else raw[:8] == b"\x89PNG\r\n\x1a\n"):
        raise ValueError("the photo does not match its type")
    return hand, language, mime, data


def _line_points(raw: dict) -> dict[str, list[list[float]]]:
    """Up to 6 (x, y) fractions per line, each 0..1; a line that is missing or badly shaped is quietly left out, so a
    drawing mistake never fails the whole reading (the text sections are what matters; the overlay is a bonus)."""
    points = raw.get("points")
    if not isinstance(points, dict):
        return {}
    cleaned: dict[str, list[list[float]]] = {}
    for line in LINES:
        path = points.get(line)
        if not isinstance(path, list) or not 2 <= len(path) <= 10:
            continue
        good = []
        for point in path:
            if not (isinstance(point, list) and len(point) == 2 and all(isinstance(v, (int, float)) and not isinstance(v, bool) and 0 <= v <= 1 for v in point)):
                good = None
                break
            good.append([round(float(point[0]), 4), round(float(point[1]), 4)])
        if good:
            cleaned[line] = good
    return cleaned


def validate(raw: object) -> dict | None:
    """{'palm': False} when the AI saw no palm; the five sections (and any usable line points) when it did; None when
    the reply breaks the rules."""
    if not isinstance(raw, dict) or not isinstance(raw.get("palm"), bool):
        return None
    if raw["palm"] is False:
        return {"palm": False}
    reading = {"palm": True}
    for key in (*LINES, "summary"):
        text = raw.get(key)
        if not isinstance(text, str):
            return None
        text = " ".join(text.split())
        if not MIN_CHARS <= len(text) <= MAX_CHARS or BANNED.search(text):
            return None
        reading[key] = text
    reading["points"] = _line_points(raw)
    # The free view shows these 2-3 sentence versions; the paid one shows the detailed ones above.
    given = raw.get("short") if isinstance(raw.get("short"), dict) else {}
    short = {}
    for key in (*LINES, "summary"):
        text = given.get(key)
        text = " ".join(text.split()) if isinstance(text, str) else ""
        too_few = len([part for part in re.split(r"(?<=[.!?।])\s+", text) if part.strip()]) < SHORT_SENTENCES
        if too_few or not SHORT_MIN <= len(text) <= SHORT_MAX or BANNED.search(text):
            sentences = re.split(r"(?<=[.!?।])\s+", reading[key])   # no usable short version: the first sentences
            text = " ".join(sentences[:SHORT_SENTENCES])
        short[key] = text
    reading["short"] = short
    # The paid extras: kept only when clean, so an odd extra never fails the whole reading.
    mounts = raw.get("mounts")
    if isinstance(mounts, str):
        mounts = " ".join(mounts.split())
        if MIN_CHARS <= len(mounts) <= MAX_CHARS and not BANNED.search(mounts):
            reading["mounts"] = mounts
    remedies = raw.get("remedies")
    if isinstance(remedies, list):
        clean = [" ".join(item.split()) for item in remedies if isinstance(item, str)]
        clean = [item for item in clean if 15 <= len(item) <= 300 and not BANNED.search(item)][:4]
        if clean:
            reading["remedies"] = clean
    return reading


def reading(payload: object) -> dict:
    """{'status': 'ok'|'not_palm'|'off'|'unavailable', 'reading': {...}|None}. The photo is not kept."""
    hand, language, mime, data = check_request(payload)
    if not enabled():
        return {"status": "off", "reading": None}
    name = assistant.LANGUAGES[language]
    found = None
    for attempt in range(2):
        prompt = PROMPT.format(language=name) + (REMINDER.format(language=name) if attempt else "")
        text = assistant.complete(SYSTEM.format(hand=hand, language=name), prompt, json_output=True,
                                  max_tokens=3000, image=(mime, data))
        found = validate(_parse(text)) if text else None
        if found is None and text and not attempt:
            continue  # One schema retry for malformed or rejected AI output.
        # Vision replies sometimes slip into English; ask once more in the user's language (keep the second answer).
        if found and found["palm"] and not attempt and not all(assistant.in_language(found[key], language) for key in (*LINES, "summary")):
            continue
        break
    if found is None:
        if text:
            assistant.mark_invalid_output()
        return {"status": "unavailable", "reading": None}
    if not found["palm"]:
        return {"status": "not_palm", "reading": None}
    found.pop("palm")
    return {"status": "ok", "reading": found}


def draw_lines(payload: object) -> dict:
    """The user's own palm photo with the main lines drawn on it by Black Forest Labs (Flux), as a data URL.
    {'status': 'ok'|'off'|'unavailable', 'image': str|None}. The photo is sent for this one request and not kept."""
    hand, _language, mime, data = check_request(payload)
    if not enabled() or assistant.image_provider() != "bfl":
        return {"status": "off", "image": None}
    found = assistant.edit_image(LINES_PROMPT.format(hand=hand), (mime, data))
    if not found:   # the provider's reason (e.g. which model refused) helps fix the setting; it has no user data
        reason = re.sub(r"'input': '[^']*'?", "", assistant.LAST_ERROR["text"] or "")   # never echo the photo's data
        return {"status": "unavailable", "image": None, "detail": reason[:200]}
    out_mime, out_data = found
    return {"status": "ok", "image": f"data:{out_mime};base64,{out_data}"}

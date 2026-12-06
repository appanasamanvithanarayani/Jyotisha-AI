"""Detailed AI reports that a paid add-on unlocks: the complete Kundli report, dosha remedies, the full Kundli
matching explanation and the full sign-match explanation.

The app sends the calculated facts (signs, houses, scores; never a name, birth place or photo) and the language; the
AI writes titled sections plus a few simple remedies. Every line is checked like the other AI text (length, banned
words such as gemstones or frightening predictions). The app keeps the report on the phone once written, so a paid
report is written once per purchase.
"""

from __future__ import annotations

from jyotisha_ai import assistant, settings_store as store
from jyotisha_ai.daily_nudges import BANNED, _parse

MAX_FACTS, MAX_FACT_CHARS = 100, 700   # the same limits as the chat assistant
SYSTEM = (
    "You are an experienced temple pantulu (purohit) and family astrologer, sitting with a family after looking at "
    "this horoscope, telling them in {language} what you see and exactly what to do, addressing the reader "
    "respectfully as 'you' (in Telugu 'మీరు', in Hindi 'आप'). Base every statement ONLY on the facts given; "
    "favourable factors lean positive, difficult ones get a calm word of care and a remedy. "
    "VOICE: write the way a real priest SPEAKS, not the way a book or website is written. Short, natural spoken "
    "sentences, the everyday words people use at home and at the temple (for Telugu: natural spoken Telugu with "
    "words like స్నానం చేసి, దీపం పెట్టి, నైవేద్యం, ప్రదక్షిణలు, అర్చన, తీర్థం; for Hindi: everyday Hindi like "
    "नहा-धोकर, दीया जलाइए, भोग लगाइए, परिक्रमा). Talk directly: 'Don't worry about this.', 'Do this one thing.', "
    "'This period is good for you, use it.' Give instructions step by step in the order you would do them: when to "
    "wake or bathe, which day, which deity or temple, what to offer (lamp with ghee or sesame oil, flowers, jaggery, "
    "rice, green gram, bananas, tulasi, bilva, water to the Sun and so on), which mantra and how many times (11, 21 "
    "or 108), for how many weeks. No vague advice like 'practise mindfulness' or 'maintain balance', no corporate or "
    "textbook phrasing, no 'it is optional' or 'if you wish' hedging. Be warm and reassuring, never frightening. "
    "Never predict death, illness, accidents or exact dates; never mention guarantees, gemstones, money requests, "
    "paid rituals or homams you would perform for a fee, links or contact details. Remedies are simple traditional "
    "things anyone can do at home or at a temple: a prayer or mantra, a day of the week, a colour, a lamp, "
    "pradakshina, a small charity (food, clothes, water, feeding a cow) or a habit. Never mention AI, apps, software, "
    "calculations, rules, approximations, reviews, disclaimers or that the text was generated. Reply with JSON only."
)
# The complete Kundli report reads like a Jathaka Phalitam: the dasha periods (with their years) are its timeline.
TIMELINE_NOTE = (
    " For this report you may, and should, name the years and months of the dasha periods given in the facts (for "
    "example 'from March 2027 to 2030'), but no other dates."
)
FORMAT = (
    "\nReturn a JSON object: {{\"sections\": [{{\"title\": short heading, \"text\": the section, \"remedy\": optional, "
    "what to do for just this part, spoken as the priest would say it, 15 to 40 words}}...], \"remedies\": "
    "[each remedy 15 to 40 words, spoken like a priest's instruction: what to do, on which day, how many times or weeks]}}. The \"remedies\" list is required and must not be empty. Write every title, text and remedy in {language}, in "
    "the {language} script.\nFacts:\n{facts}"
)
KINDS = {
    "kundli_complete": (
        "Write the reader's personal Jathaka Phalitam (horoscope reading) as their family pantulu would tell it in person, in these "
        "sections: 1) their nature and life path (100 to 140 words); 2) 'where you stand now': the period running now "
        "(its Mahadasha and Antardasha by name, until when, and what it is bringing them in work, money, family and "
        "health; 100 to 140 words); 3) one section for each coming period in the facts, in order, titled with its "
        "planets and years (what improves, what to be careful about and how to use that time; 60 to 100 words each, "
        "and give each of these periods its own \"remedy\": a remedy and a practical tip for that time); "
        "4) career and work; 5) money and wealth; 6) marriage and family; 7) health and wellbeing; 8) education and "
        "growth (each 70 to 110 words, saying which of the periods above are best for it, each with its own \"remedy\": "
        "one tip that makes that part of life better); 9) simple daily habits for a better life (60 to 100 words: "
        "routine, food, rest, relationships and attitude that suit this chart). Then 5 remedies chosen for this chart, "
        "each saying what to do, on which day and how often."),
    "dosha_remedies": (
        "Explain the doshas in these facts for the reader: one section per dosha that is present or running (what it "
        "means for them and how strong it is, 60 to 100 words), and one short section on what is favourable in their "
        "chart. Then 5 remedies for these doshas, each saying what to do, on which day and how often."),
    "kundli_match_full": (
        "Explain this Kundli matching for the couple: an overall section (80 to 120 words), one section for each of "
        "the eight kootas given (1 or 2 sentences each, what that score means for this couple), one section on the "
        "strengths of the match and one on what to be careful about. Then 4 remedies, especially for any Nadi, "
        "Bhakoot or Manglik dosha present."),
    "sign_match_full": (
        "Explain the compatibility of these two Moon signs: sections on the overall match (80 to 120 words), the "
        "emotional bond, communication, family life and prosperity, challenges, and tips for the pair (each 50 to 90 "
        "words). Then 3 remedies for harmony between them."),
}
MIN_TEXT, MAX_TEXT = 30, 1500
MIN_REMEDIES = 3   # every paid report ends with remedies; a reply without them is asked for once more


def enabled() -> bool:
    return store.value("JYOTISHA_AI_PAID_REPORTS", "1") == "1" and assistant.available()


def check_request(payload: object) -> tuple[str, str, list[str]]:
    if not isinstance(payload, dict):
        raise ValueError("JSON object required")
    kind, language, facts = payload.get("kind"), payload.get("language"), payload.get("facts")
    if kind not in KINDS:
        raise ValueError("unknown report")
    if language not in assistant.LANGUAGES:
        raise ValueError("unsupported language")
    if not isinstance(facts, list) or not 1 <= len(facts) <= MAX_FACTS or not all(isinstance(f, str) and 0 < len(f) <= MAX_FACT_CHARS for f in facts):
        raise ValueError("facts must be a short list of strings")
    return kind, language, facts


def validate(raw: object) -> dict | None:
    """At least three clean sections (and any clean remedies); otherwise None."""
    if not isinstance(raw, dict) or not isinstance(raw.get("sections"), list):
        return None
    sections = []
    for item in raw["sections"][:18]:
        if not isinstance(item, dict):
            continue
        title, text = item.get("title"), item.get("text")
        if not isinstance(title, str) or not isinstance(text, str):
            continue
        title, text = " ".join(title.split())[:90], " ".join(text.split())
        if title and MIN_TEXT <= len(text) <= MAX_TEXT and not BANNED.search(title + " " + text):
            section = {"title": title, "text": text}
            remedy = item.get("remedy")
            if isinstance(remedy, dict):
                remedy = ": ".join(str(value).strip() for value in remedy.values() if isinstance(value, str) and value.strip())
            if isinstance(remedy, str):
                remedy = " ".join(remedy.split())
                if 15 <= len(remedy) <= 400 and not BANNED.search(remedy):
                    section["remedy"] = remedy   # a remedy or tip for just this period or part of life
            sections.append(section)
    if len(sections) < 3:
        return None
    remedies = []
    for item in raw.get("remedies") if isinstance(raw.get("remedies"), list) else []:
        if isinstance(item, dict):   # some replies give {"title": ..., "text": ...} instead of a plain line
            item = ": ".join(str(value).strip() for value in item.values() if isinstance(value, str) and value.strip())
        if isinstance(item, str):
            item = " ".join(item.split())
            if 15 <= len(item) <= 400 and not BANNED.search(item):
                remedies.append(item)
    return {"sections": sections, "remedies": remedies[:6]}


def report(payload: object) -> dict:
    """{'status': 'ok'|'off'|'unavailable', 'report': {...}|None}."""
    kind, language, facts = check_request(payload)
    if not enabled():
        return {"status": "off", "report": None}
    name = assistant.LANGUAGES[language]
    prompt = KINDS[kind] + FORMAT.format(language=name, facts="\n".join(facts))
    system = SYSTEM.format(language=name) + (TIMELINE_NOTE if kind == "kundli_complete" else "")
    best = None
    for _attempt in range(2):
        text = assistant.complete(system, prompt, json_output=True, max_tokens=8192, timeout=90.0)
        found = validate(_parse(text)) if text else None
        if found and len(found["remedies"]) >= MIN_REMEDIES:
            return {"status": "ok", "report": found}
        best = best or found   # no remedies this time: ask once more, but keep this report in case
    return {"status": "ok", "report": best} if best else {"status": "unavailable", "report": None}

"""Local-only research app with optional server-side external chat."""

from __future__ import annotations

from calendar import monthrange
import base64
import binascii
from datetime import date, datetime, time, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from importlib.resources import files
import hmac
import ipaddress
import html
import json
import sqlite3
import math
import re
import threading
import time as clock_time
from collections import deque
from threading import Lock
import os
from pathlib import Path
import secrets
from threading import Timer
from urllib.parse import parse_qs, urlsplit
import urllib.error
import urllib.request

from jyotisha_ai import activity_ledger, admin, morning_push, special_push, assistant, chakra_forecast, chat_quota, daily_nudges, daily_rashiphal, life_guide, life_guide_text, moon_sign, paid_reports, palm, partner_portrait, payments, play_billing, popup_teasers, push, settings_store as store, tarot, place_normalizer
from jyotisha_ai.ayanamsha import AyanamshaUnavailableError, TRUE_METHOD_ID, true_lahiri_for_utc
from jyotisha_ai import varshphal as varshphal_lib, yearly
from jyotisha_ai.birth_resolution import BirthResolutionError, _approved_catalog, _matching_places, _pinned_zone, nearby_place, resolve_birth, suggest_places
from jyotisha_ai.chart import calculate_chart
from jyotisha_ai.kundli_details import kundli_details
from jyotisha_ai.day_panchang import DayPanchangError, day_panchang, month_calendar
from jyotisha_ai.chart_validation import ChartValidationError, validate_local_chart_runtime
from jyotisha_ai.knowledge.catalog import load_knowledge
from jyotisha_ai.knowledge.inventory import inventory_report


MAX_REQUEST_BYTES = 8192
PUBLIC_API_PER_MINUTE = 120
PUBLIC_ASK_PER_MINUTE = 8
PUBLIC_ASK_PER_DAY = 60
VISITOR_COOKIE = "jyotisha_visitor"
VISITOR_MAX_AGE = 365 * 24 * 60 * 60
OBSERVABILITY_ROUTES = {
    "/api/chart": "research_chart", "/api/birth-chart": "kundli", "/api/chakra-forecast": "kundli", "/api/varshphal": "kundli", "/api/prashna": "prashna", "/api/year-transits": "rashiphal", "/api/panchang-noon": "panchang",
    "/api/panchang-month": "calendar", "/api/day-panchang": "panchang", "/api/month-calendar": "calendar",
    "/api/places": "place_search", "/api/nearby-place": "nearby_place", "/api/ask": "ai_chat", "/api/nudges": "nudges",
    "/api/rashiphal": "rashiphal", "/api/rashiphal-teasers": "rashiphal", "/api/popup-teasers": "rashiphal", "/api/life-guide": "life_guide", "/api/life-guide-text": "life_guide_text",
    "/api/moon-sign": "moon_sign", "/api/tarot": "tarot", "/api/palm": "palm", "/api/palm-lines": "palm", "/api/paid-report": "payments",
    "/api/partner-portrait": "partner_portrait", "/api/rating": "rating",
    "/api/payment/create-order": "payments", "/api/payment/verify": "payments", "/api/play-purchase/verify": "payments",
    "/api/chat-quota": "ai_chat",
}


def _cookie_value(header: str, name: str) -> str:
    for part in (header or "").split(";"):
        found, _, value = part.strip().partition("=")
        if found == name:
            return value
    return ""


class TTLCache:
    """Small in-memory cache of finished calculations (the same date and city always gives the same Panchang)."""

    def __init__(self, max_entries: int = 4000, ttl_seconds: float = 1800.0) -> None:
        self._items: dict[object, tuple[float, object]] = {}
        self._max, self._ttl = max_entries, ttl_seconds
        self._lock = Lock()

    def get(self, key: object, now: float | None = None):
        now = clock_time.monotonic() if now is None else now
        with self._lock:
            hit = self._items.get(key)
            if hit is None or now - hit[0] >= self._ttl:
                self._items.pop(key, None)
                return None
            return hit[1]

    def put(self, key: object, value: object, now: float | None = None) -> None:
        now = clock_time.monotonic() if now is None else now
        with self._lock:
            if len(self._items) >= self._max:
                self._items.pop(next(iter(self._items)))   # drop the oldest entry
            self._items[key] = (now, value)


_RESULT_CACHE = TTLCache()
_IN_FLIGHT: dict = {}
_IN_FLIGHT_LOCK = threading.Lock()


def _single_flight(key, compute):
    """Run ``compute`` once per key at a time: an identical request that arrives while it runs (the app asks for the
    same month from two screens at start-up) waits for that result instead of doing the same CPU-heavy work again."""
    if key is None:
        return compute()
    with _IN_FLIGHT_LOCK:
        lock = _IN_FLIGHT.setdefault(key, threading.Lock())
    with lock:
        cached = _RESULT_CACHE.get(key)
        if cached is not None:
            return cached
        try:
            return compute()
        finally:
            with _IN_FLIGHT_LOCK:
                if _IN_FLIGHT.get(key) is lock:
                    del _IN_FLIGHT[key]


class RateLimiter:
    """Small in-memory sliding-window limiter; fine for one instance, use one per process."""

    def __init__(self) -> None:
        self._hits: dict[str, deque] = {}
        self._lock = Lock()

    def allow(self, key: str, limit: int, window_seconds: float, now: float | None = None) -> bool:
        now = clock_time.monotonic() if now is None else now
        with self._lock:
            hits = self._hits.setdefault(key, deque())
            while hits and now - hits[0] >= window_seconds:
                hits.popleft()
            if len(hits) >= limit:
                return False
            hits.append(now)
            if len(self._hits) > 20000:   # forget idle clients so memory stays bounded
                for stale in [name for name, queue in self._hits.items() if not queue or now - queue[-1] >= window_seconds][:10000]:
                    self._hits.pop(stale, None)
            return True

    def remaining(self, key: str, limit: int, window_seconds: float, now: float | None = None) -> int:
        """Return the allowance left without consuming it."""
        now = clock_time.monotonic() if now is None else now
        with self._lock:
            hits = self._hits.setdefault(key, deque())
            while hits and now - hits[0] >= window_seconds:
                hits.popleft()
            return max(0, limit - len(hits))
MAX_ASK_BYTES = 49152  # chart facts for the optional assistant
MAX_PALM_BYTES = 900_000  # a resized palm photo (base64 JPEG); used once, never stored
DEFAULT_PORT = 8765
PRIVATE_LAN_RANGES = tuple(ipaddress.IPv4Network(value) for value in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))


def _validated_bind_host(host: str) -> str:
    """Permit only loopback or an exact RFC1918 IPv4 address, never a wildcard."""
    if host == "127.0.0.1":
        return host
    try:
        address = ipaddress.IPv4Address(host)
    except ipaddress.AddressValueError as exc:
        raise ValueError("LAN IP must be an explicit private IPv4 address") from exc
    if not any(address in network for network in PRIVATE_LAN_RANGES):
        raise ValueError("LAN IP must be an explicit private IPv4 address")
    return str(address)


BASE_CSP = ("default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; manifest-src 'self'; "
            "worker-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'")
ADS_SCRIPT = "https://pagead2.googlesyndication.com https://*.googlesyndication.com https://www.googletagservices.com https://partner.googleadservices.com https://fundingchoicesmessages.google.com https://*.adtrafficquality.google"
ADS_FRAME = "https://googleads.g.doubleclick.net https://*.googlesyndication.com https://tpc.googlesyndication.com https://www.google.com https://fundingchoicesmessages.google.com https://*.adtrafficquality.google"
# Razorpay Checkout loads its own script and opens payment-method UI (UPI apps, 3D-Secure, bank pages) in an iframe;
# without these the browser silently blocks the script tag and "pay instead" does nothing, with no visible error.
RAZORPAY_SCRIPT = "https://checkout.razorpay.com"
RAZORPAY_CONNECT = "https://api.razorpay.com https://lumberjack.razorpay.com"
RAZORPAY_FRAME = "https://api.razorpay.com https://checkout.razorpay.com"
RAZORPAY_IMG = "https://*.razorpay.com"
ADS_CONNECT = "https://pagead2.googlesyndication.com https://*.googlesyndication.com https://*.doubleclick.net https://*.google.com https://fundingchoicesmessages.google.com https://*.adtrafficquality.google"


def _adsense_client() -> str:
    """Google AdSense publisher id (ca-pub-...) from JYOTISHA_ADSENSE_CLIENT, or '' while ads are off (the default)."""
    value = store.value("JYOTISHA_ADSENSE_CLIENT")
    return value if re.fullmatch(r"ca-pub-\d{10,20}", value) else ""


TEST_BANNER_ID = "ca-app-pub-3940256099942544/6300978111"   # Google's public test banner unit
TEST_REWARDED_ID = "ca-app-pub-3940256099942544/5224354917"
TEST_INTERSTITIAL_ID = "ca-app-pub-3940256099942544/1033173712"


def _teasers() -> dict | None:
    """Hourly 'reading reminder' notifications scheduled on the phone: how often and between which hours (None = off)."""
    def hour(name: str, default: int, low: int, high: int) -> int:
        raw = store.value(name, str(default))
        return int(raw) if raw.isdigit() and low <= int(raw) <= high else default

    every = hour("JYOTISHA_TEASER_HOURS", 0, 0, 12)
    start, end = hour("JYOTISHA_TEASER_FROM", 5, 0, 23), hour("JYOTISHA_TEASER_TO", 21, 0, 23)
    if not every or end < start:
        return None
    return {"every_hours": every, "from": start, "to": end}


def _other_chat_reminders() -> dict:
    """Public schedule and copy for opted-in Android phones; no private settings included."""
    mode = store.value("JYOTISHA_OTHER_CHAT_REMINDERS", "three_weekly")
    if mode not in ("off", "daily", "three_weekly"):
        mode = "three_weekly"
    hour = store.number("JYOTISHA_OTHER_CHAT_HOUR", 18)
    minute = store.number("JYOTISHA_OTHER_CHAT_MINUTE", 15)
    copy = {
        lang: {part: store.value(f"JYOTISHA_OTHER_CHAT_{part.upper()}_{lang.upper()}")[:limit]
               for part, limit in (("title", 70), ("body", 170), ("question", 220))}
        for lang in ("te", "en", "hi")
    }
    return {"mode": mode, "hour": hour if 0 <= hour <= 23 else 18,
            "minute": minute if 0 <= minute <= 59 else 15, "copy": copy}


def _welcome_month_offer() -> dict:
    delay = store.number("JYOTISHA_WELCOME_MONTH_OFFER_MINUTES", 30)
    return {
        "on": store.value("JYOTISHA_WELCOME_MONTH_OFFER_ON", "1") == "1",
        "minutes": delay if 1 <= delay <= 1440 else 30,
        "copy": {lang: {part: store.value(f"JYOTISHA_WELCOME_MONTH_OFFER_{part.upper()}_{lang.upper()}")[:limit]
                       for part, limit in (("title", 70), ("body", 170))}
                 for lang in ("te", "en", "hi")},
    }


def _daily_spotlight() -> dict:
    hour = store.number("JYOTISHA_DAILY_SPOTLIGHT_HOUR", 12)
    minute = store.number("JYOTISHA_DAILY_SPOTLIGHT_MINUTE", 30)
    return {"on": store.value("JYOTISHA_DAILY_SPOTLIGHT_ON", "1") == "1",
            "hour": hour if 0 <= hour <= 23 else 12,
            "minute": minute if 0 <= minute <= 59 else 30}


def _app_ads() -> dict | None:
    """Settings for the banner shown by the native Android app (AdMob), or None while it is switched off (the default).

    JYOTISHA_APP_ADS=1 switches it on and 0/unset off, with no app update needed. JYOTISHA_ADMOB_BANNER_ID is your own
    banner unit (ca-app-pub-<16 digits>/<10 digits>); without it Google's test banner is used and the ads are test ads.
    """
    if store.value("JYOTISHA_APP_ADS") != "1":
        return None

    def unit_id(name: str, test_unit: str) -> str:
        value = store.value(name)
        return value if re.fullmatch(r"ca-app-pub-\d{16}/\d{10}", value) else test_unit

    banner = unit_id("JYOTISHA_ADMOB_BANNER_ID", TEST_BANNER_ID)
    own = banner != TEST_BANNER_ID
    config = {"enabled": True, "banner_id": banner, "testing": (not own) or store.value("JYOTISHA_ADMOB_TESTING") == "1"}
    # A rewarded ad before a Kundli is generated, and an occasional ad between screens; both off unless switched on.
    rewarded_kundli = store.value("JYOTISHA_REWARDED_KUNDLI") == "1"
    rewarded_chat = store.value("JYOTISHA_REWARDED_CHAT") == "1"
    # "Watch an ad to see the reading" for Tarot and Palm (every reading) and Rashiphal (once a day), like Palm AI.
    result_defaults = (("tarot", "1"), ("palm", "1"), ("rashiphal", "1"), ("lifeguide", "1"), ("signmatch", "1"), ("moon", "0"), ("numbers", "0"), ("partner", "1"))
    rewarded_results = {feature: store.value(f"JYOTISHA_REWARDED_{feature.upper()}", default) == "1" for feature, default in result_defaults}
    if any(rewarded_results.values()):
        config["rewarded"] = {feature: True for feature, on in rewarded_results.items() if on}
    if rewarded_kundli or rewarded_chat or any(rewarded_results.values()):
        config["rewarded_id"] = unit_id("JYOTISHA_ADMOB_REWARDED_ID", TEST_REWARDED_ID)
    if rewarded_kundli:
        config["rewarded_kundli"] = True
        config["rewarded_free_minutes"] = 10
    if rewarded_chat:
        # Free AI questions per day, then a rewarded ad buys a few more; the rule-based answers stay free.
        def count(name: str, default: int) -> int:
            raw = store.value(name)
            return int(raw) if raw.isdigit() and 1 <= int(raw) <= 100 else default

        config["chat_free_questions"] = count("JYOTISHA_CHAT_FREE_QUESTIONS", 10)
        config["chat_bonus_questions"] = count("JYOTISHA_CHAT_BONUS_QUESTIONS", 5)
    if store.value("JYOTISHA_ONBOARDING_BANNER", "1") == "1":
        config["onboarding_banner"] = True
    if store.value("JYOTISHA_LAUNCH_AD", "0") == "1":
        config["launch_interstitial_id"] = unit_id("JYOTISHA_ADMOB_INTERSTITIAL_ID", TEST_INTERSTITIAL_ID)
    if store.value("JYOTISHA_ONBOARDING_ADS", "1") == "1":
        # Two full-screen ads during the first-run steps (after the opening screen, and after name + birth date).
        config["onboarding_interstitial_id"] = unit_id("JYOTISHA_ADMOB_INTERSTITIAL_ID", TEST_INTERSTITIAL_ID)
    if store.value("JYOTISHA_INTERSTITIAL") == "1":
        config["interstitial_id"] = unit_id("JYOTISHA_ADMOB_INTERSTITIAL_ID", TEST_INTERSTITIAL_ID)
        config["interstitial_every"] = 4          # at most one ad per this many screen switches
        config["interstitial_gap_seconds"] = 180   # and never twice within this many seconds
    # The Home reports shortcut has its own full-screen ad; reopening reports from the menu stays free of ads.
    config["reports_interstitial_id"] = unit_id("JYOTISHA_ADMOB_INTERSTITIAL_ID", TEST_INTERSTITIAL_ID)
    return config


def _paid_questions_on() -> bool:
    """AI questions are counted on the server whenever paid add-ons are on (Play Billing or Razorpay)."""
    return (play_billing.enabled() or payments.enabled()) and play_billing.product_enabled(chat_quota.PRODUCT_ID)


def _payments_config() -> dict | None:
    """Public payment configuration; native Play prices are replaced with localized on-device prices. Google Play
    Billing takes priority for the named one-time products when both are configured; Razorpay sells the same
    products by its own web checkout whenever Play Billing is off."""
    config: dict = {}
    if play_billing.enabled():
        config.update(play_billing.public_config())
    elif payments.enabled():
        config.update({"provider": "razorpay", "products": payments.product_catalog()})
    if payments.enabled():
        config.update({"key_id": payments.key_id(), "chat_bonus_rs": payments.price_paise("chat_bonus") // 100,
                       "unlock_rs": payments.price_paise("unlock") // 100})
    return config or None


def _notice() -> dict | None:
    """A message to show on top of every screen: maintenance first, else the announcement while it is current."""
    if store.value("JYOTISHA_MAINTENANCE") == "1":
        return {"kind": "maintenance", "text": store.value("JYOTISHA_MAINTENANCE_MESSAGE", "We are doing some maintenance."), "link": None}
    text = store.value("JYOTISHA_ANNOUNCEMENT")
    until = store.value("JYOTISHA_ANNOUNCEMENT_UNTIL")
    if not text or (until and until < date.today().isoformat()):
        return None
    link = store.value("JYOTISHA_ANNOUNCEMENT_LINK")
    return {"kind": "announcement", "text": text, "link": link if link.startswith("https://") else None}


def _content_security_policy() -> str:
    ads, razorpay = bool(_adsense_client()), payments.enabled()
    if not ads and not razorpay:
        return BASE_CSP
    csp = BASE_CSP
    script = " ".join(filter(None, [ADS_SCRIPT if ads else "", RAZORPAY_SCRIPT if razorpay else ""]))
    connect = " ".join(filter(None, [ADS_CONNECT if ads else "", RAZORPAY_CONNECT if razorpay else ""]))
    frame = " ".join(filter(None, [ADS_FRAME if ads else "", RAZORPAY_FRAME if razorpay else ""]))
    img = " ".join(filter(None, ["https:" if ads else "", RAZORPAY_IMG if razorpay else ""]))
    csp = csp.replace("script-src 'self' 'unsafe-inline'", f"script-src 'self' 'unsafe-inline' {script}")
    csp = csp.replace("connect-src 'self'", f"connect-src 'self' {connect}")
    csp = csp.replace("img-src 'self' data:", f"img-src 'self' data: {img}")
    return f"{csp}; frame-src {frame}"


def _privacy_ads_item() -> str:
    if not _adsense_client() and _app_ads():
        return ("<li><b>Advertising.</b> The Android app shows ads from Google AdMob. Google and its partners may use an advertising identifier or similar technologies "
                "to serve and measure ads and, where you agree, to personalise them. You can reset or opt out of ad personalisation in your Android settings "
                "(Settings → Google → Ads), and manage consent in the app when asked. We also keep the first-party activity history described below and do not sell data. Our hosting provider may keep "
                "standard technical request records (such as IP address and time) for a short period for security.</li>")
    if not _adsense_client():
        return "<li>We do not run advertising or sell data. We keep the first-party activity history described below. Our hosting provider may keep standard technical request records (such as IP address and time) for a short period for security.</li>"
    return ("<li><b>Advertising.</b> This site shows ads from Google AdSense. Google and its partners may use cookies or similar technologies to serve and measure ads, "
            "and, where you agree, to personalise them. You can manage this through the consent message shown to you, and see or change your ad settings at "
            "<a href=\"https://adssettings.google.com\">adssettings.google.com</a>; see also <a href=\"https://policies.google.com/technologies/ads\">how Google uses data from sites that use its services</a>. "
            "We keep the first-party activity history described below and do not sell data. Our hosting provider may keep standard technical request records (such as IP address and time) for a short period for security.</li>")


def _asset_links() -> list | None:
    """Digital Asset Links for the Android wrapper (Trusted Web Activity); None until it is configured.

    Set JYOTISHA_ANDROID_PACKAGE (e.g. com.example.jyotisha) and JYOTISHA_ANDROID_SHA256 (the app signing
    certificate fingerprint(s) from Play Console, comma separated, like AB:CD:...).
    """
    package = os.environ.get("JYOTISHA_ANDROID_PACKAGE", "").strip()
    prints = [item.strip().upper() for item in os.environ.get("JYOTISHA_ANDROID_SHA256", "").split(",") if item.strip()]
    if not package or not prints or not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+", package) or not all(re.fullmatch(r"([0-9A-F]{2}:){31}[0-9A-F]{2}", item) for item in prints):
        return None
    return [{"relation": ["delegate_permission/common.handle_all_urls"], "target": {"namespace": "android_app", "package_name": package, "sha256_cert_fingerprints": prints}}]


_RELEASE_CACHE: dict = {"at": -1e9, "info": None}


def _apk_release_repo() -> str:
    """owner/repo whose GitHub Releases hold the APK (JYOTISHA_APK_RELEASE_REPO), or '' to serve downloads/jyotisha.apk."""
    value = os.environ.get("JYOTISHA_APK_RELEASE_REPO", "").strip()
    return value if re.fullmatch(r"[A-Za-z0-9_.-]{1,100}/[A-Za-z0-9_.-]{1,100}", value) else ""


def _latest_apk_release(repo: str) -> dict | None:
    """Version and size of jyotisha.apk in the repo's latest GitHub Release; cached for 15 minutes, None if unknown."""
    now = clock_time.monotonic()
    if now - _RELEASE_CACHE["at"] < 900:
        return _RELEASE_CACHE["info"]
    info = None
    try:
        request = urllib.request.Request(f"https://api.github.com/repos/{repo}/releases/latest",
                                         headers={"Accept": "application/vnd.github+json", "User-Agent": "jyotisha-ai-server"})
        with urllib.request.urlopen(request, timeout=5) as response:
            release = json.loads(response.read())
        asset = next((a for a in release.get("assets", []) if a.get("name") == "jyotisha.apk"), None)
        if asset:
            info = {"version": str(release.get("name") or release.get("tag_name") or "latest")[:20], "size": int(asset.get("size", 0)),
                    "url": str(asset.get("browser_download_url", ""))}
    except (urllib.error.URLError, TimeoutError, OSError, ValueError, TypeError, AttributeError):
        info = None
    _RELEASE_CACHE.update(at=now, info=info)
    return info


_APK_LOCK = Lock()
MAX_APK_BYTES = 80 * 1024 * 1024


def _cached_apk(repo: str) -> Path | None:
    """The latest release's APK, downloaded once from GitHub into the data folder and served from this domain.

    Returns None if it cannot be fetched (the caller then falls back to GitHub's own download link).
    """
    release = _latest_apk_release(repo)
    if not release or not re.fullmatch(r"[0-9A-Za-z._-]{1,20}", release["version"]):
        return None
    url = release.get("url", "")
    if not url.startswith(f"https://github.com/{repo}/releases/download/"):
        return None
    folder = store.data_dir() / "apk"
    target = folder / f"jyotisha-{release['version']}.apk"
    if target.is_file() and (not release["size"] or target.stat().st_size == release["size"]):
        return target
    with _APK_LOCK:
        if target.is_file() and (not release["size"] or target.stat().st_size == release["size"]):
            return target
        try:
            folder.mkdir(parents=True, exist_ok=True)
            partial = folder / f".{target.name}.part"
            request = urllib.request.Request(url, headers={"User-Agent": "jyotisha-ai-server"})
            total = 0
            with urllib.request.urlopen(request, timeout=60) as response, partial.open("wb") as out:
                while chunk := response.read(256 * 1024):
                    total += len(chunk)
                    if total > MAX_APK_BYTES:
                        raise ValueError("APK too large")
                    out.write(chunk)
            if release["size"] and total != release["size"]:
                raise ValueError("incomplete download")
            with partial.open("rb") as check:
                if check.read(4) != b"PK\x03\x04":
                    raise ValueError("not an APK")
            partial.replace(target)
            for old in folder.glob("jyotisha-*.apk"):
                if old != target:
                    old.unlink(missing_ok=True)   # keep only the newest version
            return target
        except (urllib.error.URLError, TimeoutError, OSError, ValueError):
            try:
                (folder / f".{target.name}.part").unlink(missing_ok=True)
            except OSError:
                pass
            return None


def _project_root() -> Path:
    """Folder holding data/. JYOTISHA_HOME wins (installed images); otherwise the source checkout."""
    configured = os.environ.get("JYOTISHA_HOME")
    return Path(configured).resolve() if configured else Path(__file__).resolve().parents[2]


def research_status(root: Path) -> dict:
    """Return review metadata, not unreviewed claims or source text."""
    inventory = inventory_report(root)
    _, knowledge = load_knowledge(root)
    return {
        "inventory_areas": inventory.get("areas", 0),
        "inventory_by_status": inventory.get("by_status", {}),
        "knowledge_records": knowledge.get("records", 0),
        "knowledge_by_review_status": knowledge.get("by_review_status", {}),
        "chart_validation_status": "limited_two_synthetic_case_comparison",
        "ai_model_status": "not_trained",
        "predictions_available": False,
    }


def _interface_languages() -> list[str]:
    """Locale codes shipped with the page; only English has been reviewed."""
    names = sorted(item.name[:-3] for item in files("jyotisha_ai.web").joinpath("locales").iterdir() if item.name.endswith(".js"))
    return ["en"] + [code for code in names if code != "en"]


def deployment_readiness() -> dict:
    """Public-launch gate; liveness and local usability do not imply readiness."""
    return {
        "public_deployment_ready": False,
        "blockers": [
            "The local HTTP server has no production TLS, authentication, or rate limiting.",
            "Birth-data privacy and retention controls have not been reviewed for public use.",
            "Only two synthetic chart cases have been compared; production accuracy is not established.",
            "No reviewed multilingual Jyotisha model or interpretation service exists.",
        ],
        "supported_interface_languages": _interface_languages(),
        "reviewed_interface_languages": ["en"],
        "arbitrary_language_support": False,
    }


def birth_chart_readiness(root: Path) -> dict:
    """Tell the UI its blockers before collecting any birth details."""
    blockers = []
    try:
        _approved_catalog(root)
    except BirthResolutionError as exc:
        blockers.append(str(exc))
    try:
        _pinned_zone("Etc/UTC")
    except BirthResolutionError as exc:
        blockers.append(str(exc))
    try:
        validate_local_chart_runtime()
    except (ChartValidationError, AyanamshaUnavailableError) as exc:
        blockers.append(str(exc))
    return {
        "can_calculate": not blockers,
        "blockers": blockers,
        "message": (
            "Local experimental chart calculation is available; results are not verified for general use."
            if not blockers else "Birth-chart calculation is unavailable. Do not enter personal birth details yet."
        ),
        "validation_scope": "two synthetic sidereal chart comparisons; not all dates, places, or Jathakam features",
    }


def birth_input_status(payload: object, root: Path | None = None) -> dict:
    """Validate the three user inputs; never infer missing chart settings."""
    if not isinstance(payload, dict):
        raise ValueError("request must be a JSON object")
    if set(payload) != {"dob", "pob", "tob"}:
        raise ValueError("provide only dob, pob, and tob")
    dob, pob, tob = (payload[key] for key in ("dob", "pob", "tob"))
    if not isinstance(dob, str) or len(dob) != 10:
        raise ValueError("dob must be an ISO date (YYYY-MM-DD)")
    if not isinstance(tob, str) or len(tob) not in (5, 8):
        raise ValueError("tob must be a 24-hour local time (HH:MM or HH:MM:SS)")
    if not isinstance(pob, str) or not 2 <= len(pob.strip()) <= 200 or any(ord(c) < 32 for c in pob):
        raise ValueError("pob must be a nonempty place name without control characters")
    try:
        parsed_date = date.fromisoformat(dob)
        time.fromisoformat(tob)
    except ValueError as exc:
        raise ValueError("invalid dob or tob") from exc
    if not 1800 <= parsed_date.year <= 2100:
        raise ValueError("supported birth year range is 1800–2100")
    try:
        resolved = resolve_birth(root or _project_root(), dob, pob, tob)
    except BirthResolutionError as exc:
        return {
            "status": "resolution_unavailable",
            "chart": None,
            "message": f"No chart was calculated: {exc}.",
            "required_before_calculation": [
                "A verified, unambiguous offline birthplace and historical time-zone resolution",
                "A documented, independently validated ayanamsha calculation convention",
            ],
        }
    try:
        validate_local_chart_runtime()
        moment = datetime.fromisoformat(resolved["local_datetime"])
        ayanamsha, tt_jd = true_lahiri_for_utc(moment)
        place = resolved["place"]
        chart = calculate_chart(moment, place["latitude"], place["longitude"], ayanamsha, TRUE_METHOD_ID)
    except (ChartValidationError, AyanamshaUnavailableError, ValueError) as exc:
        return {
            "status": "calculation_unavailable", "chart": None,
            "message": f"No chart was calculated: {exc}.",
        }
    chart["validation_status"] = "limited_two_synthetic_case_comparison_not_general_validation"
    chart["input"]["ayanamsha_source"] = "IAE 1985 Lahiri true epoch; IAU1976 precession; Wahr1980 nutation via PyERFA 2.0.1.5"
    chart["input"]["ayanamsha_tt_julian_date"] = tt_jd
    chart["conventions"]["ayanamsha"] = TRUE_METHOD_ID
    chart["conventions"]["limitations"] = "Experimental; two synthetic reference charts only; mean-node Rahu/Ketu and Navamsa are display details; no other Vargas, house cusps, or interpretation"
    try:
        details = kundli_details(chart, moment)
    except (ValueError, KeyError, ArithmeticError):
        details = None  # the validated chart is still returned without the extra details
    return {
        "status": "experimental_chart", "chart": chart, "details": details, "resolved_birth": resolved,
        "message": "Experimental local chart calculated. Do not treat it as a verified Jathakam or prediction.",
    }


def varshphal_status(payload: object, root: Path | None = None) -> dict:
    """Annual (Tajik) chart: the three birth inputs plus the year, recalculated here and never stored."""
    if not isinstance(payload, dict) or set(payload) != {"dob", "pob", "tob", "year"}:
        raise ValueError("provide only dob, pob, tob and year")
    year = payload["year"]
    if type(year) is not int or not 1971 <= year <= 2099:
        raise ValueError("year must be 1971..2099")
    result = birth_input_status({key: payload[key] for key in ("dob", "pob", "tob")}, root)
    if result["status"] != "experimental_chart":
        return {"status": "unavailable", "message": result["message"]}
    place = result["resolved_birth"]["place"]
    birth = datetime.fromisoformat(result["resolved_birth"]["local_datetime"])
    try:
        annual = varshphal_lib.varshphal(result["chart"], birth, year, place["latitude"], place["longitude"], _pinned_zone(place["timezone"]))
    except (ValueError, KeyError, ArithmeticError, AyanamshaUnavailableError, BirthResolutionError) as exc:
        return {"status": "unavailable", "message": f"No annual chart was calculated: {exc}."}
    return {"status": "ok", "varshphal": annual, "natal_lagna": result["chart"]["ascendant"]["rashi_index"]}


def prashna_status(payload: object, root: Path | None = None) -> dict:
    """Chart for this minute at the asker's city."""
    if not isinstance(payload, dict) or set(payload) != {"place"}:
        raise ValueError("provide only place")
    query = payload["place"]
    if not isinstance(query, str) or not 2 <= len(query.strip()) <= 200 or any(ord(c) < 32 for c in query):
        raise ValueError("place must be a city name without control characters")
    try:
        place = _matching_places(_approved_catalog(root or _project_root()), query)[0]
        moment = datetime.now(_pinned_zone(place["timezone"])).replace(second=0, microsecond=0)
        chart = varshphal_lib.prashna(moment, place["latitude"], place["longitude"])
    except (BirthResolutionError, ValueError, KeyError, ArithmeticError, AyanamshaUnavailableError) as exc:
        return {"status": "unavailable", "message": f"No Prashna chart was calculated: {exc}."}
    return {"status": "ok", "prashna": chart, "place": place["name"]}


def chakra_forecast_status(payload: object, root: Path | None = None) -> dict:
    """Recalculate from the three birth inputs, without storing them or trusting client-supplied chart positions."""
    result = birth_input_status(payload, root)
    if result["status"] != "experimental_chart":
        return {"status": "unavailable", "message": result["message"]}
    today = datetime.now(chakra_forecast.IST).date()
    return chakra_forecast.calculate(result["chart"], result["details"], date.fromisoformat(payload["dob"]), today)


def panchang_noon_status(payload: object, root: Path | None = None) -> dict:
    """Expose only experimental local-noon indices; not a daily Panchang."""
    if not isinstance(payload, dict) or set(payload) != {"date", "place"}:
        raise ValueError("provide only date and place")
    selected_date, place = payload["date"], payload["place"]
    if not isinstance(selected_date, str) or len(selected_date) != 10:
        raise ValueError("date must be YYYY-MM-DD")
    if not isinstance(place, str):
        raise ValueError("place must be a city name")
    outcome = birth_input_status({"dob": selected_date, "pob": place, "tob": "12:00"}, root)
    if outcome.get("chart") is None:
        return {"status": outcome["status"], "indices": None, "message": outcome["message"]}
    chart = outcome["chart"]
    indices = chart["panchanga_at_birth"]
    return {
        "status": "experimental_noon_indices",
        "date": selected_date,
        "place": outcome["resolved_birth"]["place"]["name"],
        "local_datetime": outcome["resolved_birth"]["local_datetime"],
        "indices": {
            "tithi_index": indices["tithi_index"],
            "nakshatra_index": indices["nakshatra_index"],
            "nakshatra_pada": indices["nakshatra_pada"],
            "yoga_index": indices["yoga_index"],
            "karana_half_tithi_index": indices["karana_half_tithi_index"],
            "civil_weekday_index_sunday_first": indices["civil_weekday_index_sunday_first"],
        },
        "method": chart["conventions"]["ephemeris"] + "; " + chart["input"]["ayanamsha_id"],
        "message": "Experimental indices at local noon; not a sunrise-based daily Panchang. No transition times, lunar month, or festival dates are calculated.",
    }


def panchang_month_status(payload: object, root: Path | None = None) -> dict:
    """Calculate each civil date's local-noon indices; never claim sunrise Panchang."""
    if not isinstance(payload, dict) or set(payload) != {"year", "month", "place"}:
        raise ValueError("provide only year, month, and place")
    year, month, place_query = payload["year"], payload["month"], payload["place"]
    if type(year) is not int or type(month) is not int or not 1970 <= year <= 2100 or not 1 <= month <= 12:
        raise ValueError("year must be 1970..2100 and month must be 1..12")
    if not isinstance(place_query, str) or not 2 <= len(place_query.strip()) <= 200 or any(ord(c) < 32 for c in place_query):
        raise ValueError("place must be a city name without control characters")
    try:
        catalog = _approved_catalog(root or _project_root())
        place = _matching_places(catalog, place_query)[0]
        zone = _pinned_zone(place["timezone"])
        validate_local_chart_runtime()
        days = []
        for day in range(1, monthrange(year, month)[1] + 1):
            naive = datetime(year, month, day, 12, 0)
            candidates = [naive.replace(tzinfo=zone, fold=fold) for fold in (0, 1)]
            valid = [moment for moment in candidates if moment.astimezone(timezone.utc).astimezone(zone).replace(tzinfo=None) == naive]
            if not valid or (len(valid) == 2 and valid[0].utcoffset() != valid[1].utcoffset()):
                raise BirthResolutionError("local noon is missing or ambiguous on a calendar date")
            moment = valid[0]
            ayanamsha, _ = true_lahiri_for_utc(moment)
            chart = calculate_chart(moment, place["latitude"], place["longitude"], ayanamsha, TRUE_METHOD_ID)
            indices = chart["panchanga_at_birth"]
            days.append({
                "date": naive.date().isoformat(),
                "tithi_index": indices["tithi_index"],
                "nakshatra_index": indices["nakshatra_index"],
                "nakshatra_pada": indices["nakshatra_pada"],
                "yoga_index": indices["yoga_index"],
                "karana_half_tithi_index": indices["karana_half_tithi_index"],
                "civil_weekday_index_sunday_first": indices["civil_weekday_index_sunday_first"],
            })
    except (BirthResolutionError, ChartValidationError, AyanamshaUnavailableError, ValueError) as exc:
        return {"status": "calculation_unavailable", "days": None, "message": f"No calendar was calculated: {exc}."}
    return {
        "status": "experimental_noon_month", "year": year, "month": month,
        "place": place["name"], "country_code": place["country_code"],
        "local_time": "12:00", "timezone": place["timezone"],
        "today_local_date": datetime.now(timezone.utc).astimezone(zone).date().isoformat(),
        "method": f"astronomy-engine 2.1.19; {TRUE_METHOD_ID}; approved GeoNames and pinned IANA tzdata",
        "days": days,
        "message": "Experimental local-noon indices for each date; not sunrise Panchang, transition times, lunar months, festivals, or predictions.",
    }


def day_panchang_status(payload: object, root: Path | None = None) -> dict:
    """Sunrise-based day Panchang for one date and city; no result on any failure."""
    if not isinstance(payload, dict) or set(payload) != {"date", "place"}:
        raise ValueError("provide only date and place")
    if not isinstance(payload["date"], str) or not isinstance(payload["place"], str):
        raise ValueError("date and place must be text")
    base = root or _project_root()
    key = ("day", str(base), payload["date"].strip(), payload["place"].strip().lower())
    if key is not None and (cached := _RESULT_CACHE.get(key)) is not None:
        return cached
    def compute():
        try:
            day = day_panchang(base, payload["date"], payload["place"])
        except (DayPanchangError, ChartValidationError, AyanamshaUnavailableError) as exc:
            return {"status": "calculation_unavailable", "day": None, "message": f"No day Panchang was calculated: {exc}."}
        result = {"status": day["status"], "day": day, "message": day["message"]}
        _RESULT_CACHE.put(key, result)
        return result
    return _single_flight(key, compute)


def month_calendar_status(payload: object, root: Path | None = None) -> dict:
    """Sunrise Tithi/Nakshatra for every day of a month; no result on any failure."""
    if not isinstance(payload, dict) or set(payload) != {"year", "month", "place"}:
        raise ValueError("provide only year, month, and place")
    base = root or _project_root()
    key = ("month", str(base), payload["year"], payload["month"], payload["place"].strip().lower()) if isinstance(payload["place"], str) and type(payload["year"]) is int and type(payload["month"]) is int else None
    if key is not None and (cached := _RESULT_CACHE.get(key)) is not None:
        return cached
    def compute():
        try:
            result = month_calendar(base, payload["year"], payload["month"], payload["place"])
        except (DayPanchangError, ChartValidationError, AyanamshaUnavailableError) as exc:
            return {"status": "calculation_unavailable", "days": None, "message": f"No calendar was calculated: {exc}."}
        if key is not None:
            _RESULT_CACHE.put(key, result)
        return result
    return _single_flight(key, compute)


def place_suggestions_status(payload: object, root: Path | None = None) -> dict:
    if not isinstance(payload, dict) or set(payload) != {"query"}:
        raise ValueError("provide only a place query")
    try:
        suggestions = suggest_places(root or _project_root(), payload["query"])
    except BirthResolutionError as exc:
        return {"status": "lookup_unavailable", "suggestions": None, "message": str(exc)}
    return {"status": "ok", "suggestions": suggestions}


def nearby_place_status(payload: object, root: Path | None = None) -> dict:
    if not isinstance(payload, dict) or set(payload) != {"latitude", "longitude"}:
        raise ValueError("provide only latitude and longitude")
    try:
        candidate = nearby_place(root or _project_root(), payload["latitude"], payload["longitude"])
    except BirthResolutionError as exc:
        return {"status": "lookup_unavailable", "candidate": None, "message": str(exc)}
    return {"status": "candidate" if candidate else "no_nearby_city", "candidate": candidate,
            "message": "Confirm the suggested city; current location is not a birth location." if candidate else
            "No approved catalog city within 25 km; enter a city manually."}


def nudges_status(payload: object) -> dict:
    """AI-written notification copy for the coming days in one language (shared by everyone; no personal data)."""
    if not isinstance(payload, dict):
        raise ValueError("JSON object required")
    language, start, days = payload.get("language"), payload.get("from"), payload.get("days", 7)
    if language not in assistant.LANGUAGES:
        raise ValueError("unsupported language")
    if not isinstance(start, str) or not isinstance(days, int) or not 1 <= days <= 8:
        raise ValueError("from (YYYY-MM-DD) and days (1-8) required")
    try:
        first = date.fromisoformat(start)
    except ValueError as exc:
        raise ValueError("invalid from date") from exc
    today = datetime.now(timezone.utc).date()
    if not today - timedelta(days=2) <= first <= today + timedelta(days=2):
        raise ValueError("from must be within two days of today")
    if not daily_nudges.enabled():
        return {"status": "off", "batches": {}}
    return {"status": "ok", "batches": daily_nudges.batches(first, days, language)}


def moon_sign_status(payload: object) -> dict:
    """The Moon Sign page's five sections for one sign (1..12) and language: shared by everyone, no personal data."""
    if not isinstance(payload, dict):
        raise ValueError("JSON object required")
    language, sign = payload.get("language"), payload.get("sign")
    if language not in assistant.LANGUAGES:
        raise ValueError("unsupported language")
    if not isinstance(sign, int) or isinstance(sign, bool) or not 1 <= sign <= 12:
        raise ValueError("sign must be 1..12")
    if not moon_sign.enabled():
        return {"status": "off", "readings": None}
    found = moon_sign.sections_for(sign, language)
    return {"status": "ok" if found else "unavailable", "readings": found}


def _rashiphal_request(payload: object) -> tuple[str, date]:
    if not isinstance(payload, dict):
        raise ValueError("JSON object required")
    language, day = payload.get("language"), payload.get("date")
    if language not in assistant.LANGUAGES:
        raise ValueError("unsupported language")
    try:
        chosen = date.fromisoformat(day) if isinstance(day, str) else None
    except ValueError:
        chosen = None
    today = datetime.now(timezone.utc).date()
    if chosen is None or not today - timedelta(days=2) <= chosen <= today + timedelta(days=2):
        raise ValueError("date must be within two days of today")
    return language, chosen


def rashiphal_teasers_status(payload: object) -> dict:
    """AI-written lines for the "see this week's Rashiphal?" pop-up, a few per sign (shared by everyone; no personal data)."""
    language, chosen = _rashiphal_request(payload)
    if not popup_teasers.enabled():
        return {"status": "off", "teasers": None}
    found = popup_teasers.teasers(chosen, language)
    return {"status": "ok" if found else "unavailable", "teasers": found}


def popup_teasers_status(payload: object) -> dict:
    """AI-written lines for feature pop-ups (shared by everyone; no personal data)."""
    language, chosen = _rashiphal_request(payload)
    if not popup_teasers.enabled():
        return {"status": "off", "teasers": None}
    found = popup_teasers.product_teasers(chosen, language)
    return {"status": "ok" if found else "unavailable", "teasers": found}


def rashiphal_status(payload: object) -> dict:
    """The AI-written daily Rashiphal paragraphs for one date and language (shared by everyone; no personal data)."""
    if not isinstance(payload, dict):
        raise ValueError("JSON object required")
    language, day = payload.get("language"), payload.get("date")
    if language not in assistant.LANGUAGES:
        raise ValueError("unsupported language")
    try:
        chosen = date.fromisoformat(day) if isinstance(day, str) else None
    except ValueError:
        chosen = None
    today = datetime.now(timezone.utc).date()
    if chosen is None or not today - timedelta(days=2) <= chosen <= today + timedelta(days=2):
        raise ValueError("date must be within two days of today")
    lucky = daily_rashiphal.lucky(chosen)   # calculated, so it is there even without the AI
    if not daily_rashiphal.enabled():
        return {"status": "off", "readings": None, "lucky": lucky}
    found = daily_rashiphal.readings(chosen, language)
    return {"status": "ok" if found else "unavailable", "readings": found, "lucky": lucky}


def experimental_chart(payload: object) -> dict:
    """Invoke the existing calculator only after explicit acknowledgement.

    No location lookup, offset inference, stored birth record, interpretation,
    training-data export, or alternate astronomy backend is provided.
    """
    if not isinstance(payload, dict):
        raise ValueError("request must be a JSON object")
    if payload.get("experimental_ack") is not True:
        raise ValueError("acknowledge that chart results are experimental and not independently benchmarked")
    required = {"birth_datetime", "latitude", "longitude", "ayanamsha_degrees", "ayanamsha_id", "ayanamsha_source"}
    if not required.issubset(payload):
        raise ValueError("birth date/time, coordinates, and sourced ayanamsha are required")
    if not isinstance(payload["birth_datetime"], str):
        raise ValueError("birth_datetime must be ISO date/time text")
    try:
        moment = datetime.fromisoformat(payload["birth_datetime"])
    except ValueError as exc:
        raise ValueError("invalid birth date/time") from exc
    if moment.tzinfo is None or moment.utcoffset() is None:
        raise ValueError("birth time must contain an explicit UTC offset")
    if abs(moment.utcoffset()) > timedelta(hours=14):
        raise ValueError("UTC offset must be within ±14 hours")
    values = []
    for key in ("latitude", "longitude", "ayanamsha_degrees"):
        value = payload[key]
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
            raise ValueError(f"{key} must be a finite number")
        values.append(float(value))
    ayanamsha_id = payload["ayanamsha_id"]
    source = payload["ayanamsha_source"]
    if not isinstance(ayanamsha_id, str) or not ayanamsha_id.strip() or len(ayanamsha_id) > 120:
        raise ValueError("ayanamsha_id must be a short, nonempty label")
    if not isinstance(source, str) or not source.strip() or len(source) > 300:
        raise ValueError("ayanamsha_source must identify the value's provenance")
    result = calculate_chart(moment, *values, ayanamsha_id.strip())
    result["input"]["ayanamsha_source"] = source.strip()
    result["notice"] = "Experimental calculation only; no independently verified chart or Jyotisha interpretation."
    return result


class LocalServer(ThreadingHTTPServer):
    # On Windows SO_REUSEADDR can permit two listeners on one port, causing
    # requests to alternate between old and new code after a restart.
    allow_reuse_address = False

    def __init__(self, port: int = DEFAULT_PORT, root: Path | None = None, *, bind_host: str = "127.0.0.1", lan_passcode: str | None = None,
                 public: bool = False, allowed_hosts: tuple[str, ...] = (), trust_proxy: bool = False, ask_daily_limit: int = 1000):
        if isinstance(port, bool) or not isinstance(port, int) or not 0 <= port <= 65535:
            raise ValueError("port must be an integer in 0..65535")
        self.public = bool(public)
        if self.public:
            if bind_host not in ("0.0.0.0", "127.0.0.1"):
                raise ValueError("public mode binds 0.0.0.0 (or 127.0.0.1 for tests)")
            host = bind_host
        else:
            host = _validated_bind_host(bind_host)
        self.allowed_hosts = tuple(name.strip().lower() for name in allowed_hosts if name.strip())
        self.trust_proxy = bool(trust_proxy)
        self.ask_daily_limit = int(ask_daily_limit)
        self.limiter = RateLimiter()
        self.lan_enabled = host != "127.0.0.1" and not self.public
        if self.lan_enabled and (not isinstance(lan_passcode, str) or len(lan_passcode) < 16):
            raise ValueError("LAN preview requires a passcode of at least 16 characters")
        self.lan_passcode = lan_passcode if self.lan_enabled else None
        self.project_root = root or _project_root()
        super().__init__((host, port), LocalHandler)


class LocalHandler(BaseHTTPRequestHandler):
    server: LocalServer

    def _local_host(self) -> bool:
        if self.server.public:
            host = (self.headers.get("Host") or "").strip().lower()
            name = host if host.startswith("[") else host.rsplit(":", 1)[0]
            return bool(name) and (not self.server.allowed_hosts or name in self.server.allowed_hosts)
        return self.headers.get("Host") == f"{self.server.server_address[0]}:{self.server.server_port}"

    def _origin_ok(self) -> bool:
        origin = self.headers.get("Origin")
        if origin is None:
            return True
        if self.server.public:
            return urlsplit(origin).netloc.lower() == (self.headers.get("Host") or "").strip().lower()
        return origin == f"http://{self.server.server_address[0]}:{self.server.server_port}"

    def _client(self) -> str:
        if self.server.trust_proxy:
            forwarded = (self.headers.get("X-Forwarded-For") or "").split(",")[0].strip()
            if forwarded:
                return forwarded[:64]
        return self.client_address[0]

    def _limited(self, path: str) -> bool:
        """Public mode only: answer 429 and return True when this client is over its allowance."""
        if not self.server.public or not path.startswith("/api/"):
            return False
        who, limiter = self._client(), self.server.limiter
        allowed = limiter.allow(f"api:{who}", PUBLIC_API_PER_MINUTE, 60.0)
        limited_code = ""
        if allowed and path == "/api/palm":
            # A photo read by the AI costs more: a few a day per visitor, on top of the shared AI allowance below.
            allowed = limiter.allow(f"palm-day:{who}", store.number("JYOTISHA_PALM_PER_VISITOR_DAY", 5), 86400.0)
        if allowed and path == "/api/paid-report":
            # A long AI report: only written after a purchase (the app keeps it), so a modest daily cap is plenty.
            allowed = limiter.allow(f"paid-report-day:{who}", 20, 86400.0)
        if allowed and path == "/api/palm-lines":
            # Drawing the lines is an image edit (paid per image): the same few a day as palm readings.
            allowed = limiter.allow(f"palm-lines-day:{who}", store.number("JYOTISHA_PALM_PER_VISITOR_DAY", 5), 86400.0)
        if allowed and path == "/api/partner-portrait":
            # Image generation costs more still: its own, smaller daily allowance per visitor.
            allowed = limiter.allow(f"portrait-day:{who}", store.number("JYOTISHA_PARTNER_PORTRAIT_PER_VISITOR_DAY", 3), 86400.0)
            if not allowed:
                limited_code = "partner_daily_limit"
        if allowed and path == "/api/rating":
            allowed = limiter.allow(f"rating-day:{who}", 5, 86400.0)
        if allowed and path in ("/api/payment/create-order", "/api/payment/verify"):
            # Each real order/verify call reaches Razorpay's API; a per-minute cap is enough to stop abuse.
            allowed = limiter.allow(f"payment:{who}", 10, 60.0)
        if allowed and path == "/api/play-purchase/verify":
            # The Android client deliberately retries a completed Play purchase while Google's Publisher API catches
            # up.  Keep a separate allowance so those recovery attempts cannot be blocked by earlier checkout taps.
            allowed = limiter.allow(f"play-verify:{who}", 30, 60.0)
        if allowed and path in ("/api/ask", "/api/tarot", "/api/palm"):   # AI calls share the same allowance
            today = clock_time.strftime("%Y-%m-%d", clock_time.gmtime())
            # These three can be changed in the admin panel without restarting.
            per_minute = store.number("JYOTISHA_ASK_PER_VISITOR_MINUTE", PUBLIC_ASK_PER_MINUTE)
            per_day = store.number("JYOTISHA_ASK_PER_VISITOR_DAY", PUBLIC_ASK_PER_DAY)
            site_day = store.number("JYOTISHA_ASK_DAILY_LIMIT", self.server.ask_daily_limit)
            allowed = (limiter.allow(f"ask-min:{who}", per_minute, 60.0) and limiter.allow(f"ask-day:{who}", per_day, 86400.0)
                       and limiter.allow(f"ask-all:{today}", site_day, 86400.0))
        if not allowed:
            store.stats.record("rate_limited")
            if limited_code == "partner_daily_limit":
                self._json(429, {"error": "daily illustration limit reached; try again tomorrow", "code": limited_code}, {"Retry-After": "86400"})
            else:
                self._json(429, {"error": "too many requests, please try again later"}, {"Retry-After": "60"})
        return not allowed

    def _authorized(self) -> bool:
        if not self.server.lan_enabled:
            return True
        header = self.headers.get("Authorization", "")
        credentials = ""
        if header.startswith("Basic ") and len(header) <= 256:
            try:
                credentials = base64.b64decode(header[6:], validate=True).decode("utf-8")
            except (ValueError, UnicodeError, binascii.Error):
                pass
        username, separator, passcode = credentials.partition(":")
        if separator and hmac.compare_digest(username, "preview") and hmac.compare_digest(passcode, self.server.lan_passcode):
            return True
        self._json(401, {"error": "LAN preview access code required"}, {"WWW-Authenticate": 'Basic realm="Jyotisha LAN Preview"'})
        return False

    def log_message(self, _format: str, *args: object) -> None:
        # Do not log request paths, query strings, or personal birth inputs.
        return

    def _send(self, status: int, body: bytes, content_type: str, extra_headers: dict[str, str] | None = None) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Content-Security-Policy", _content_security_policy())
        if self.server.public and self.headers.get("X-Forwarded-Proto") == "https":
            self.send_header("Strict-Transport-Security", "max-age=31536000")
        for name, value in (extra_headers or {}).items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def _json(self, status: int, data: object, extra_headers: dict[str, str] | None = None) -> None:
        if getattr(self, "_activity_path", ""):
            try:
                activity_ledger.api_result(self._activity_device, self._activity_path, getattr(self, "_activity_payload", None),
                                           data, status, round((clock_time.monotonic() - self._activity_at) * 1000),
                                           assistant.failure_code() if self._activity_path in ("/api/ask", "/api/palm", "/api/tarot")
                                           and isinstance(data, dict) and data.get("status") == "unavailable" else "")
            except (OSError, ValueError, TypeError, sqlite3.Error) as exc:
                print(f"activity ledger write failed: {type(exc).__name__}")
        self._send(status, json.dumps(data, ensure_ascii=False, allow_nan=False).encode("utf-8"), "application/json; charset=utf-8", extra_headers)

    # ------------------------------------------------------------------ admin panel (needs JYOTISHA_ADMIN_PASSWORD)
    def _secure(self) -> bool:
        return self.headers.get("X-Forwarded-Proto") == "https"

    def _admin_signed_in(self) -> bool:
        return admin.session_valid(admin.cookie_from(self.headers.get("Cookie", "")))

    def _chat_device(self, payload: object) -> str:
        """The phone's anonymous id for the AI-question count (the visitor cookie or address if it sent none)."""
        return chat_quota.device_key(payload.get("device_id") if isinstance(payload, dict) else None, self._visitor() or self._client())

    def _visitor(self) -> str:
        value = _cookie_value(self.headers.get("Cookie", ""), VISITOR_COOKIE)
        return value if re.fullmatch(r"[A-Za-z0-9_-]{20,64}", value) else ""

    def _visitor_cookie(self, value: str) -> str:
        return f"{VISITOR_COOKIE}={value}; Path=/; Max-Age={VISITOR_MAX_AGE}; HttpOnly; SameSite=Lax" + ("; Secure" if self._secure() else "")

    def _admin_state(self) -> dict:
        current = assistant.provider()
        return {
            "settings": store.describe(), "audit": store.audit_tail(), "stats": store.stats.snapshot(14),
            "stats_history": store.stats.history(), "analytics": store.analytics.snapshot(),
            "ratings": store.ratings_snapshot(),
            "server": {"ai_provider": current, "ai_ready": current is not None, "host": (self.headers.get("Host") or "")[:100],
                       "data_dir": str(store.data_dir()), "session_minutes": admin.SESSION_SECONDS // 60},
            "live": {"app_ads": _app_ads(), "notice": _notice(), "adsense": _adsense_client() or None},
            "payments": {"ready": play_billing.enabled() or payments.enabled(),
                         "provider": "google_play" if play_billing.enabled() else ("razorpay" if payments.enabled() else None),
                         "providers": {"google_play": play_billing.enabled(), "razorpay": payments.enabled()},
                         "google_play_selected": play_billing.selected(),
                         "chat_bonus_rs": payments.price_paise("chat_bonus") // 100,
                         "reading_unlock_rs": payments.price_paise("unlock") // 100,
                         **({"products": play_billing.public_config()["products"]} if store.value("JYOTISHA_PLAY_BILLING", "0") == "1" else {})},
            "push": {**push.status(), "languages": list(assistant.LANGUAGES.items()), "pages": list(push.PAGES)},
        }

    def _admin_get(self, path: str) -> None:
        if not admin.enabled():
            self._json(404, {"error": "not found"})
            return
        no_index = {"X-Robots-Tag": "noindex, nofollow, noarchive"}
        if path == "/admin":
            self._send(200, files("jyotisha_ai.web").joinpath("admin.html").read_bytes(), "text/html; charset=utf-8", no_index)
        elif path == "/admin.js":
            self._send(200, files("jyotisha_ai.web").joinpath("admin.js").read_bytes(), "application/javascript; charset=utf-8", no_index)
        elif not self._admin_signed_in():
            self._json(401, {"error": "sign in required"}, no_index)
        elif path == "/api/admin/activity":
            query = parse_qs(urlsplit(self.path).query)
            try:
                self._json(200, activity_ledger.snapshot(query.get("device", [""])[0], 100, query.get("category", ["all"])[0]), no_index)
            except ValueError as exc:
                self._json(400, {"error": str(exc)}, no_index)
        elif path == "/api/admin/activity/overview":
            query = parse_qs(urlsplit(self.path).query)
            try:
                self._json(200, activity_ledger.overview(query.get("device", [""])[0]), no_index)
            except ValueError as exc:
                self._json(400, {"error": str(exc)}, no_index)
        elif path == "/api/admin/activity/download":
            self._send(200, activity_ledger.backup_bytes(), "application/vnd.sqlite3",
                       {**no_index, "Content-Disposition": 'attachment; filename="jyotirmaya-activity.sqlite3"'})
        elif path == "/api/admin/activity/export":
            self._send(200, activity_ledger.export_csv_bytes(), "text/csv; charset=utf-8",
                       {**no_index, "Content-Disposition": 'attachment; filename="jyotirmaya-activity.csv"'})
        else:
            self._json(200, self._admin_state(), no_index)

    def _admin_post(self, path: str, payload: object) -> None:
        if not admin.enabled():
            self._json(404, {"error": "not found"})
            return
        if self.headers.get("X-Admin") != "1":
            self._json(403, {"error": "missing admin header"})
            return
        if not isinstance(payload, dict):
            raise ValueError("JSON object required")
        who, limiter = self._client(), self.server.limiter
        if path == "/api/admin/login":
            if not limiter.allow(f"admin-login:{who}", admin.MAX_FAILURES * 3, admin.FAILURE_WINDOW):
                self._json(429, {"error": "too many sign-in attempts, wait a few minutes"}, {"Retry-After": "600"})
            elif admin.password_matches(str(payload.get("password", ""))):
                self._json(200, {"ok": True}, {"Set-Cookie": admin.set_cookie(admin.make_session(), self._secure())})
            else:
                clock_time.sleep(0.4)   # slows down guessing
                self._json(401, {"error": "wrong password"})
            return
        if not self._admin_signed_in():
            self._json(401, {"error": "sign in required"})
            return
        if path == "/api/admin/logout":
            self._json(200, {"ok": True}, {"Set-Cookie": admin.clear_cookie(self._secure())})
        elif path == "/api/admin/save":
            changes = payload.get("changes")
            if not isinstance(changes, dict):
                raise ValueError("changes required")
            entries = store.update(changes, "admin")
            self._json(200, {"saved": len(entries), **self._admin_state()})
        elif path == "/api/admin/test-ai":
            if not limiter.allow(f"admin-ai:{who}", 6, 60.0):
                self._json(429, {"error": "slow down"})
                return
            sample = {"question": "Reply with the single word OK.", "language": "en", "facts": ["Test: connection check"], "history": []}
            result = assistant.ask_status(sample)
            self._json(200, {"provider": assistant.provider(), "ok": "answer" in result, "status": result.get("status", "ok")})
        elif path == "/api/admin/test-image":
            if not limiter.allow(f"admin-image:{who}", 4, 60.0):
                self._json(429, {"error": "slow down"})
                return
            if not partner_portrait.enabled():
                self._json(200, {"ok": False, "detail": "Off: needs an image provider (Gemini or fal.ai) with its API key set, and the 'AI ideal-partner illustration' setting switched on"})
                return
            found = assistant.generate_image("A simple abstract pattern of soft pastel watercolour shapes, no text, no people.")
            self._json(200, {"ok": found is not None, "detail": "" if found is not None else (assistant.LAST_ERROR["text"] or "no image in the reply")})
        elif path == "/api/admin/nudges":
            # Today's AI-written notification copy for one language (writes it now if it does not exist yet).
            language = payload.get("language")
            if language not in assistant.LANGUAGES:
                self._json(400, {"error": "unknown language"})
                return
            today = datetime.now(timezone.utc).date()
            retry = payload.get("retry") is True
            batch = None if retry else daily_nudges.cached(today, language)
            if batch is None and daily_nudges.enabled() and limiter.allow(f"admin-nudges:{who}", 10, 3600.0):
                batch = daily_nudges.generate(today, language, force=retry)
            if batch is None and not retry:
                batch = daily_nudges.cached(today, language)
            reason = None if batch is not None else daily_nudges.LAST_REPORT.get((today.isoformat(), language))
            if batch is None and not daily_nudges.enabled():
                reason = "Off in AI chat settings, or no AI provider / API key is set up"
            self._json(200, {"enabled": daily_nudges.enabled(), "date": today.isoformat(), "batch": batch, "reason": reason})
        elif path == "/api/admin/push":
            # A notification to every installed app (or one language), through Firebase.
            if not limiter.allow(f"admin-push:{who}", 10, 3600.0):
                self._json(429, {"error": "at most 10 messages an hour"})
                return
            try:
                message = push.validate(payload.get("title"), payload.get("body"), payload.get("audience"), payload.get("page", "home"),
                                        tuple(assistant.LANGUAGES), payload.get("ask", ""), payload.get("date", ""))
                message_id = push.send(message)
            except push.PushError as exc:
                self._json(400, {"error": str(exc)})
                return
            store.log_event("PUSH", "send", message["topic"], message["title"], "admin")
            self._json(200, {"ok": True, "id": message_id, **self._admin_state()})
        else:
            self._json(404, {"error": "not found"})

    def do_GET(self) -> None:  # noqa: N802 - BaseHTTPRequestHandler API
        path = urlsplit(self.path).path
        if path == "/healthz":
            self._json(200, {"ok": True})
            return
        if not self._local_host():
            self._json(403, {"error": "local host required"})
            return
        if not self._authorized():
            return
        if self._limited(path):
            return
        if path in ("/admin", "/admin.js", "/api/admin/state", "/api/admin/activity", "/api/admin/activity/overview", "/api/admin/activity/download", "/api/admin/activity/export"):
            self._admin_get(path)
            return
        if path == "/":
            store.stats.record("page_views", self._client())
            existing_visitor = self._visitor()
            visitor = existing_visitor or secrets.token_urlsafe(24)
            store.analytics.visit(visitor)
            body = files("jyotisha_ai.web").joinpath("birth.html").read_bytes()
            self._send(200, body, "text/html; charset=utf-8", {"Set-Cookie": self._visitor_cookie(visitor)} if not existing_visitor else None)
        elif path in ("/manifest.webmanifest", "/sw.js"):
            body = files("jyotisha_ai.web").joinpath(path[1:]).read_bytes()
            self._send(200, body, "application/manifest+json" if path.endswith(".webmanifest") else "application/javascript; charset=utf-8")
        elif path in ("/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png"):
            self._send(200, files("jyotisha_ai.web").joinpath(path[1:]).read_bytes(), "image/png", {"Cache-Control": "public, max-age=86400"})
        elif path == "/.well-known/assetlinks.json":
            links = _asset_links()
            if links is None:
                self._json(404, {"error": "not found"})
            else:
                self._json(200, links)
        elif path == "/download":
            apk = self.server.project_root / "downloads" / "jyotisha.apk"
            page = files("jyotisha_ai.web").joinpath("download.html").read_text(encoding="utf-8")
            release = _latest_apk_release(_apk_release_repo()) if _apk_release_repo() else None
            if _apk_release_repo():
                size = f"{release['size'] / 1_000_000:.1f} MB" if release and release["size"] else "latest"
                version = release["version"] if release else "latest"
            elif apk.is_file():
                size = f"{apk.stat().st_size / 1_000_000:.1f} MB"
                version = (apk.with_name("VERSION").read_text(encoding="utf-8").strip()[:20] if apk.with_name("VERSION").is_file() else "latest")
            else:
                size, version = "not available yet", "-"
            self._send(200, page.replace("{{SIZE}}", html.escape(size)).replace("{{VERSION}}", html.escape(version)).encode("utf-8"), "text/html; charset=utf-8")
        elif path == "/download/jyotisha.apk":
            apk = self.server.project_root / "downloads" / "jyotisha.apk"
            if _apk_release_repo():
                # Always the newest build, served from this domain (copied once from the latest GitHub Release).
                store.stats.record("apk_downloads", self._client())
                cached = _cached_apk(_apk_release_repo())
                if cached is not None:
                    self._send(200, cached.read_bytes(), "application/vnd.android.package-archive",
                               {"Content-Disposition": 'attachment; filename="jyotisha.apk"', "Cache-Control": "no-cache"})
                else:   # GitHub's own link still works if the copy could not be made
                    self._send(302, b"", "text/plain; charset=utf-8",
                               {"Location": f"https://github.com/{_apk_release_repo()}/releases/latest/download/jyotisha.apk"})
            elif not apk.is_file():
                self._json(404, {"error": "not found"})
            else:
                store.stats.record("apk_downloads", self._client())
                self._send(200, apk.read_bytes(), "application/vnd.android.package-archive",
                           {"Content-Disposition": 'attachment; filename="jyotisha.apk"', "Cache-Control": "no-cache"})
        elif path == "/privacy":
            page = files("jyotisha_ai.web").joinpath("privacy.html").read_text(encoding="utf-8")
            page = page.replace("{{ADS_ITEM}}", _privacy_ads_item()).replace("{{DEVELOPER}}", html.escape(store.value("JYOTISHA_DEVELOPER", "Samanvitha")))
            self._send(200, page.replace("{{CONTACT}}", html.escape(store.value("JYOTISHA_CONTACT", "the contact listed on the app store page"))).encode("utf-8"), "text/html; charset=utf-8")
        elif path == "/refund":
            page = files("jyotisha_ai.web").joinpath("refund.html").read_text(encoding="utf-8")
            page = page.replace("{{DEVELOPER}}", html.escape(store.value("JYOTISHA_DEVELOPER", "Samanvitha")))
            self._send(200, page.replace("{{CONTACT}}", html.escape(store.value("JYOTISHA_CONTACT", "the contact listed on the app store page"))).encode("utf-8"), "text/html; charset=utf-8")
        elif path == "/pricing":
            # Payment providers (Razorpay's website review) ask for a public pricing page; built from the same
            # catalogue the app sells from, so the listed prices can never drift from the real ones.
            rows = [(product["title"], product["price_rs"]) for product in play_billing.PRODUCTS.values()]
            rows += [("Extra AI questions (instead of watching an ad)", payments.price_paise("chat_bonus") // 100),
                     ("Unlock one reading (instead of watching an ad)", payments.price_paise("unlock") // 100)]
            table = "\n  ".join(f'<tr><td>{html.escape(title)}</td><td class="price">₹{rupees}</td></tr>' for title, rupees in rows)
            page = files("jyotisha_ai.web").joinpath("pricing.html").read_text(encoding="utf-8")
            page = page.replace("{{ROWS}}", table).replace("{{DEVELOPER}}", html.escape(store.value("JYOTISHA_DEVELOPER", "Samanvitha")))
            self._send(200, page.replace("{{CONTACT}}", html.escape(store.value("JYOTISHA_CONTACT", "the contact listed on the app store page"))).encode("utf-8"), "text/html; charset=utf-8")
        elif path == "/ads.txt":
            client = _adsense_client()
            if not client:
                self._json(404, {"error": "not found"})
            else:
                self._send(200, f"google.com, pub-{client[len('ca-pub-'):]}, DIRECT, f08c47fec0942fa0\n".encode("utf-8"), "text/plain; charset=utf-8")
        elif path == "/app-ads.txt":
            # AdMob checks this file on the developer website listed on Google Play. The publisher id comes from the
            # app's own ad unit ids (ca-app-pub-<publisher>/<unit>) and the AdSense id, so there is nothing extra to set.
            publishers = []
            for name in ("JYOTISHA_ADMOB_BANNER_ID", "JYOTISHA_ADMOB_REWARDED_ID", "JYOTISHA_ADMOB_INTERSTITIAL_ID", "JYOTISHA_ADMOB_PUBLISHER"):
                match = re.fullmatch(r"(?:ca-app-)?pub-(\d{16})(?:/\d{10})?", store.value(name).replace("ca-app-pub-", "pub-"))
                if match and match.group(1) not in publishers:
                    publishers.append(match.group(1))
            client = _adsense_client()
            if client and client[len("ca-pub-"):] not in publishers:
                publishers.append(client[len("ca-pub-"):])
            if not publishers:
                self._json(404, {"error": "not found"})
            else:
                lines = "".join(f"google.com, pub-{publisher}, DIRECT, f08c47fec0942fa0\n" for publisher in publishers)
                self._send(200, lines.encode("utf-8"), "text/plain; charset=utf-8")
        elif path == "/research":
            body = files("jyotisha_ai.web").joinpath("index.html").read_bytes()
            self._send(200, body, "text/html; charset=utf-8")
        elif path == "/locales.js":
            folder = files("jyotisha_ai.web").joinpath("locales")
            parts = sorted((item for item in folder.iterdir() if item.name.endswith(".js")), key=lambda item: (item.name != "en.js", item.name))
            self._send(200, b"\n".join(item.read_bytes() for item in parts), "application/javascript; charset=utf-8")
        elif path == "/texts.js":
            folder = files("jyotisha_ai.web").joinpath("texts")
            parts = sorted(item for item in folder.iterdir() if item.name.endswith(".js")) if folder.is_dir() else []
            self._send(200, b"window.JyotishaTexts = window.JyotishaTexts || {};\n" + b"\n".join(item.read_bytes() for item in parts), "application/javascript; charset=utf-8")
        elif path in ("/app.js", "/app.css"):
            body = files("jyotisha_ai.web").joinpath(path[1:]).read_bytes()
            self._send(200, body, "application/javascript; charset=utf-8" if path.endswith(".js") else "text/css; charset=utf-8")
        elif path == "/chart-ui.js":
            body = files("jyotisha_ai.web").joinpath("chart-ui.js").read_bytes()
            self._send(200, body, "application/javascript; charset=utf-8")
        elif path == "/art.js":
            body = files("jyotisha_ai.web").joinpath("art.js").read_bytes()
            self._send(200, body, "application/javascript; charset=utf-8")
        elif path == "/numerology.js":
            body = files("jyotisha_ai.web").joinpath("numerology.js").read_bytes()
            self._send(200, body, "application/javascript; charset=utf-8")
        elif path == "/nudges.js":
            body = files("jyotisha_ai.web").joinpath("nudges.js").read_bytes()
            self._send(200, body, "application/javascript; charset=utf-8")
        elif path == "/match-ui.js":
            body = files("jyotisha_ai.web").joinpath("match-ui.js").read_bytes()
            self._send(200, body, "application/javascript; charset=utf-8")
        elif path == "/calendar-ui.js":
            body = files("jyotisha_ai.web").joinpath("calendar-ui.js").read_bytes()
            self._send(200, body, "application/javascript; charset=utf-8")
        elif path == "/panchang-names.js":
            body = files("jyotisha_ai.web").joinpath("panchang-names.js").read_bytes()
            self._send(200, body, "application/javascript; charset=utf-8")
        elif path == "/tools.js":
            body = files("jyotisha_ai.web").joinpath("tools.js").read_bytes()
            self._send(200, body, "application/javascript; charset=utf-8")
        elif path == "/more-tools.js":
            body = files("jyotisha_ai.web").joinpath("more-tools.js").read_bytes()
            self._send(200, body, "application/javascript; charset=utf-8")
        elif path == "/chart-tools.js":
            body = files("jyotisha_ai.web").joinpath("chart-tools.js").read_bytes()
            self._send(200, body, "application/javascript; charset=utf-8")
        elif path == "/fun-tools.js":
            body = files("jyotisha_ai.web").joinpath("fun-tools.js").read_bytes()
            self._send(200, body, "application/javascript; charset=utf-8")
        elif path == "/puja-guides.js":
            body = files("jyotisha_ai.web").joinpath("puja-guides.js").read_bytes()
            self._send(200, body, "application/javascript; charset=utf-8")
        elif path == "/special-copy.js":
            body = files("jyotisha_ai.web").joinpath("special-copy.js").read_bytes()
            self._send(200, body, "application/javascript; charset=utf-8")
        elif path == "/usage.js":
            body = files("jyotisha_ai.web").joinpath("usage.js").read_bytes()
            self._send(200, body, "application/javascript; charset=utf-8")
        elif path == "/ad-tracking.js":
            body = files("jyotisha_ai.web").joinpath("ad-tracking.js").read_bytes()
            self._send(200, body, "application/javascript; charset=utf-8")
        elif path == "/api/status":
            self._json(200, research_status(self.server.project_root))
        elif path == "/api/birth-readiness":
            readiness = birth_chart_readiness(self.server.project_root)
            readiness["assistant_available"] = assistant.available()
            readiness["adsense_client"] = _adsense_client() or None
            readiness["app_ads"] = _app_ads()
            readiness["payments"] = _payments_config()
            readiness["notice"] = _notice()
            readiness["teasers"] = _teasers()
            readiness["other_chat_reminders"] = _other_chat_reminders()
            readiness["welcome_month_offer"] = _welcome_month_offer()
            readiness["daily_spotlight"] = _daily_spotlight()
            readiness["special_eve_push"] = special_push.settings()["on"]
            readiness["morning_push"] = morning_push.settings()["on"] and push.status()["ready"]
            contact = store.value("JYOTISHA_CONTACT")
            readiness["contact_email"] = contact if re.fullmatch(r"[^@\s<>\"]+@[^@\s<>\"]+\.[^@\s<>\"]+", contact) else None
            self._json(200 if readiness["can_calculate"] else 503, readiness)
        elif path == "/api/partner-portrait-quota":
            limit = store.number("JYOTISHA_PARTNER_PORTRAIT_PER_VISITOR_DAY", 3)
            remaining = self.server.limiter.remaining(f"portrait-day:{self._client()}", limit, 86400.0)
            self._json(200, {"limit": limit, "remaining": remaining})
        elif path == "/api/deployment-readiness":
            self._json(503, deployment_readiness())
        else:
            self._json(404, {"error": "not found"})

    def do_POST(self) -> None:  # noqa: N802 - BaseHTTPRequestHandler API
        if not self._local_host():
            self._json(403, {"error": "local host required"})
            return
        if not self._authorized():
            return
        path = urlsplit(self.path).path
        if not path.startswith("/api/admin/"):
            self._activity_path = path
            self._activity_at = clock_time.monotonic()
            self._activity_device = activity_ledger.device_key(self.headers.get("X-Jyotisha-Device"), self._visitor())
        observed_feature = OBSERVABILITY_ROUTES.get(path)
        observed_at = clock_time.monotonic()

        def observe(success: bool) -> None:
            if observed_feature:
                store.analytics.observe(self._visitor(), observed_feature, success, round((clock_time.monotonic() - observed_at) * 1000))

        if path not in ("/api/chart", "/api/birth-chart", "/api/chakra-forecast", "/api/varshphal", "/api/prashna", "/api/year-transits", "/api/panchang-noon", "/api/panchang-month", "/api/day-panchang", "/api/month-calendar", "/api/places", "/api/nearby-place", "/api/ask", "/api/nudges", "/api/rashiphal", "/api/rashiphal-teasers", "/api/popup-teasers", "/api/life-guide", "/api/life-guide-text", "/api/moon-sign", "/api/tarot", "/api/palm", "/api/palm-lines", "/api/paid-report", "/api/partner-portrait", "/api/rating", "/api/payment/create-order", "/api/payment/verify", "/api/play-purchase/verify", "/api/chat-quota", "/api/usage", "/api/install", "/api/ad-event", "/api/activity") and not path.startswith("/api/admin/"):
            self._json(404, {"error": "not found"})
            return
        if not self._origin_ok():
            self._json(403, {"error": "cross-origin requests are blocked"})
            return
        if self._limited(path):
            observe(False)
            return
        if self.headers.get_content_type() != "application/json":
            observe(False)
            self._json(415, {"error": "JSON required"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            observe(False)
            self._json(400, {"error": "invalid request length"})
            return
        if length <= 0 or length > (MAX_ASK_BYTES if path == "/api/ask" else MAX_PALM_BYTES if path in ("/api/palm", "/api/palm-lines") else MAX_REQUEST_BYTES):
            observe(False)
            self._json(413, {"error": "request body is too large"})
            return
        try:
            payload = json.loads(self.rfile.read(length))
            if not path.startswith("/api/admin/"):
                self._activity_payload = payload
            place_adjusted = None
            place_field = "pob" if path in ("/api/birth-chart", "/api/chakra-forecast", "/api/varshphal") else "place" if path in ("/api/prashna", "/api/day-panchang", "/api/month-calendar", "/api/panchang-noon", "/api/panchang-month") else None
            if place_field and isinstance(payload, dict) and (place_field in payload or path in ("/api/birth-chart", "/api/chakra-forecast")):
                try:
                    # Typed place -> nearest city the AI model finds in the catalog -> India reference (also when empty).
                    resolved, source = place_normalizer.place_with_india_fallback(self.server.project_root, payload.get(place_field))
                    if source in ("gemini_catalog_verified", "india_reference"):
                        payload = {**payload, place_field: resolved}
                        place_adjusted = {"used": resolved, "source": source}
                        if source == "india_reference":
                            place_adjusted["approximate"] = True
                except BirthResolutionError:
                    pass  # The normal calculator reports a missing or invalid catalog.
            if path.startswith("/api/admin/"):
                self._admin_post(path, payload)
                return
            if path == "/api/activity":
                activity_ledger.client_event(self._activity_device, payload)
                self._json(200, {"ok": True})
                return
            if path == "/api/usage":
                feature = payload.get("feature") if isinstance(payload, dict) else None
                if feature not in store.FEATURE_TYPES:
                    raise ValueError("unknown feature")
                store.analytics.viewed(self._visitor(), feature)
                self._json(200, {"ok": True})
                return
            if path == "/api/install":
                platform = payload.get("platform") if isinstance(payload, dict) else None
                if platform not in ("android", "ios"):
                    raise ValueError("unknown platform")
                store.analytics.installed(self._visitor(), platform)
                self._json(200, {"ok": True})
                return
            if path == "/api/ad-event":
                ad_format = payload.get("format") if isinstance(payload, dict) else None
                event = payload.get("event") if isinstance(payload, dict) else None
                if ad_format not in store.AD_FORMATS or event not in store.AD_EVENTS:
                    raise ValueError("unknown ad event")
                store.analytics.ad_event(self._visitor(), ad_format, event)
                self._json(200, {"ok": True})
                return
            if path == "/api/chat-quota":
                carry = payload.get("carry_over") if isinstance(payload, dict) else None
                self._json(200, chat_quota.status(self._chat_device(payload), carry))
                return
            store.stats.record({"/api/birth-chart": "birth_chart", "/api/day-panchang": "day_panchang", "/api/month-calendar": "month_calendar",
                                "/api/places": "places", "/api/ask": "ai_questions"}.get(path, "other"), self._client())
            if path == "/api/birth-chart":
                result = birth_input_status(payload, self.server.project_root)
            elif path == "/api/chakra-forecast":
                result = chakra_forecast_status(payload, self.server.project_root)
            elif path == "/api/varshphal":
                result = varshphal_status(payload, self.server.project_root)
            elif path == "/api/prashna":
                result = prashna_status(payload, self.server.project_root)
            elif path == "/api/year-transits":
                if not isinstance(payload, dict) or set(payload) != {"year"}:
                    raise ValueError("provide only year")
                result = {"status": "ok", **yearly.year_transits(payload["year"])}
            elif path == "/api/panchang-noon":
                result = panchang_noon_status(payload, self.server.project_root)
            elif path == "/api/panchang-month":
                result = panchang_month_status(payload, self.server.project_root)
            elif path == "/api/day-panchang":
                result = day_panchang_status(payload, self.server.project_root)
            elif path == "/api/month-calendar":
                result = month_calendar_status(payload, self.server.project_root)
            elif path == "/api/places":
                result = place_suggestions_status(payload, self.server.project_root)
            elif path == "/api/nearby-place":
                result = nearby_place_status(payload, self.server.project_root)
            elif path == "/api/ask":
                if _paid_questions_on():
                    # Counted on the server for this phone: today's free ones first, then paid ones (kept until used).
                    # A question about a result the person bought ("Ask AI about this") is covered by that purchase.
                    device = self._chat_device(payload)
                    kind, left = chat_quota.take(device, isinstance(payload, dict) and isinstance(payload.get("paid_access"), dict))
                    if kind is None:
                        observe(True)
                        self._json(200, {"status": "limit", "questions": left})
                        return
                    try:
                        result = assistant.ask_status(payload)
                    except ValueError:
                        chat_quota.give_back(device, kind)
                        raise
                    if result.get("answer") is None:
                        left = chat_quota.give_back(device, kind)   # no answer: the question is not used up
                    result = {**result, "questions": left}
                else:
                    result = assistant.ask_status(payload)
            elif path == "/api/nudges":
                result = nudges_status(payload)
            elif path == "/api/rashiphal":
                result = rashiphal_status(payload)
            elif path == "/api/rashiphal-teasers":
                result = rashiphal_teasers_status(payload)
            elif path == "/api/popup-teasers":
                result = popup_teasers_status(payload)
            elif path == "/api/life-guide":
                result = life_guide.status(payload)
            elif path == "/api/life-guide-text":
                result = life_guide_text.status(payload)
            elif path == "/api/moon-sign":
                result = moon_sign_status(payload)
            elif path == "/api/tarot":
                result = tarot.reading(payload)
            elif path == "/api/palm":
                result = palm.reading(payload)
            elif path == "/api/palm-lines":
                result = palm.draw_lines(payload)
            elif path == "/api/paid-report":
                result = paid_reports.report(payload)
            elif path == "/api/partner-portrait":
                result = partner_portrait.portrait(payload)
            elif path == "/api/rating":
                row = store.record_rating(payload.get("stars"), payload.get("reason", ""), payload.get("language", ""))
                observe(True)
                self._json(200, {"ok": True, "stars": row["stars"]})
                return
            elif path == "/api/payment/create-order":
                payment_result = payments.create_order(payload)
                if payment_result.get("status") == "ok":
                    key = payload.get("feature") or payload.get("product_id")
                    store.analytics.payment_event(self._visitor(), key, "orders", payment_result.get("amount", 0))
                observe(payment_result.get("status") == "ok")
                self._json(200, payment_result)
                return
            elif path == "/api/payment/verify":
                payment_result = payments.verify_payment(payload, self._visitor())
                key = payment_result.get("feature") or payment_result.get("product_id")
                if payment_result.get("status") == "ok":
                    store.analytics.payment_event(self._visitor(), key, "successful",
                                                  activity_ledger.order_amount(str(payload.get("order_id", "")), self._activity_device, str(key)) or payments.price_paise_for(key), payload.get("payment_id", ""),
                                                  "razorpay")
                    if key == chat_quota.PRODUCT_ID:   # 7 more questions for this phone, once per order
                        payment_result = {**payment_result, "questions": chat_quota.grant(self._chat_device(payload), str(payload.get("order_id", "")))}
                elif isinstance(payload, dict):
                    failed_key = payload.get("feature") or payload.get("product_id")
                    if failed_key in store.PAYMENT_FEATURES:
                        store.analytics.payment_event(self._visitor(), failed_key, "failed")
                observe(payment_result.get("status") == "ok")
                self._json(200, payment_result)
                return
            elif path == "/api/play-purchase/verify":
                payment_result = play_billing.verify(payload, self._visitor())
                product_id = payload.get("product_id") if isinstance(payload, dict) else ""
                if product_id in play_billing.PRODUCTS:
                    if payment_result.get("status") == "ok":
                        store.analytics.payment_event(
                            self._visitor(), product_id, "successful",
                            play_billing.PRODUCTS[product_id]["price_rs"] * 100,
                            payload.get("purchase_token", ""),
                            "google_play",
                        )
                        if product_id == chat_quota.PRODUCT_ID:   # 7 more questions for this phone, once per purchase
                            payment_result = {**payment_result, "questions": chat_quota.grant(self._chat_device(payload), str(payload.get("purchase_token", "")))}
                    elif payment_result.get("status") != "off":
                        store.analytics.payment_event(self._visitor(), product_id, "failed")
                observe(payment_result.get("status") == "ok")
                self._json(200, payment_result)
                return
            else:
                result = experimental_chart(payload)
        except (UnicodeError, json.JSONDecodeError, ValueError) as exc:
            observe(False)
            self._json(400, {"error": str(exc)})
            return
        if place_adjusted and isinstance(result, dict):
            result = {**result, "place_resolution": place_adjusted}
        response_status = 200 if path == "/api/chart" or (path in ("/api/chakra-forecast", "/api/varshphal", "/api/prashna", "/api/year-transits") and result.get("status") == "ok") or result.get("chart") is not None or result.get("indices") is not None or result.get("days") is not None or result.get("day") is not None or result.get("suggestions") is not None or result.get("candidate") is not None or result.get("answer") is not None or result.get("batches") is not None or "readings" in result or "teasers" in result or "report" in result or "reading" in result or "variants" in result or "image" in result or result.get("status") in ("unconfigured", "unavailable") or result.get("status") == "no_nearby_city" else 422
        generation_type = {"/api/birth-chart": "kundli", "/api/ask": "ai_chat", "/api/rashiphal": "rashiphal",
                           "/api/life-guide": "life_guide", "/api/moon-sign": "moon_sign", "/api/tarot": "tarot",
                           "/api/palm": "palm", "/api/partner-portrait": "partner_portrait"}.get(path)
        if generation_type and response_status == 200 and result.get("status") not in ("off", "unavailable", "unconfigured", "not_palm"):
            if generation_type == "kundli" and isinstance(payload, dict):
                store.analytics.profile_birth_year(self._visitor(), payload.get("dob"))
            store.analytics.generated(self._visitor(), generation_type)
        observe(response_status == 200 and result.get("status") not in ("off", "unavailable", "unconfigured", "not_palm", "invalid"))
        self._json(response_status, result)


def serve_public(port: int | None = None) -> None:
    """Internet-facing mode for a container host: HTTPS is terminated by the platform in front of this process."""
    listen = port if port is not None else int(os.environ.get("PORT", "8080"))
    allowed = tuple((os.environ.get("JYOTISHA_ALLOWED_HOSTS") or "").split(","))
    trust_proxy = os.environ.get("JYOTISHA_TRUST_PROXY", "1") != "0"
    ask_limit = int(os.environ.get("JYOTISHA_ASK_DAILY_LIMIT", "1000"))
    with LocalServer(listen, bind_host="0.0.0.0", public=True, allowed_hosts=allowed, trust_proxy=trust_proxy, ask_daily_limit=ask_limit) as server:
        print(f"Jyotisha app (public mode) listening on 0.0.0.0:{server.server_port}", flush=True)
        if not server.allowed_hosts:
            print("Warning: JYOTISHA_ALLOWED_HOSTS is not set, so any Host header is accepted.", flush=True)
        if assistant.available():
            print(f"Chat assistant ON ({assistant.provider()}): daily cap {ask_limit} questions; per visitor {PUBLIC_ASK_PER_DAY}/day.", flush=True)
        special_push.start(server.project_root)   # tomorrow's special day, every evening
        morning_push.start(server.project_root)   # today's Panchang, every morning at each user's chosen time
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


def serve(port: int = DEFAULT_PORT, *, lan_ip: str | None = None, lan_minutes: int | None = None) -> None:
    """Serve on loopback by default; authenticated RFC1918 access is opt-in."""
    if lan_minutes is not None and (isinstance(lan_minutes, bool) or not isinstance(lan_minutes, int) or not 1 <= lan_minutes <= 120):
        raise ValueError("LAN duration must be 1..120 minutes")
    host = _validated_bind_host(lan_ip) if lan_ip else "127.0.0.1"
    if lan_ip and host == "127.0.0.1":
        raise ValueError("--lan-ip requires a private LAN address, not loopback")
    passcode = (os.environ.get("JYOTISHA_LAN_PASSCODE") or secrets.token_urlsafe(18)) if lan_ip else None
    with LocalServer(port, bind_host=host, lan_passcode=passcode) as server:
        print(f"Jyotisha app: http://{host}:{server.server_port}", flush=True)
        timer = None
        if server.lan_enabled:
            if lan_minutes is not None:
                timer = Timer(lan_minutes * 60, server.shutdown)
                timer.daemon = True
                timer.start()
            print(f"LAN preview username: preview | access code: {passcode}", flush=True)
            duration_notice = f"closes automatically after {lan_minutes} minutes" if lan_minutes is not None else "runs until stopped"
            print(f"LAN preview {duration_notice}. Trusted private Wi-Fi and synthetic data only; HTTP is unencrypted.", flush=True)
        print("Experimental calculations only. Press Ctrl+C to stop.")
        if assistant.available():
            destination = "generativelanguage.googleapis.com" if assistant.provider() == "gemini" else "api.anthropic.com"
            print(f"Chat assistant ON ({assistant.provider()}): questions and calculated chart facts are sent to {destination}.")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            if timer:
                timer.cancel()

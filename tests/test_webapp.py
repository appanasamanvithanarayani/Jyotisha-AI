"""Local app interface tests with synthetic requests; not astronomy validation."""

import html
import base64
import http.client
import json
from threading import Thread

import pytest

import jyotisha_ai.webapp as webapp
from jyotisha_ai.webapp import LocalServer, _validated_bind_host, birth_chart_readiness, birth_input_status, experimental_chart, panchang_month_status, panchang_noon_status, serve


@pytest.fixture
def local_server():
    server = LocalServer(port=0)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield server
    finally:
        server.shutdown()
        thread.join(timeout=3)
        server.server_close()


def request(server, method, path, body=None, headers=None):
    connection = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=30)
    connection.request(method, path, body=body, headers=headers or {})
    response = connection.getresponse()
    result = response.status, dict(response.getheaders()), response.read()
    connection.close()
    return result


def test_server_binds_only_to_loopback_and_serves_ui(local_server):
    assert local_server.server_address[0] == "127.0.0.1"
    status, headers, body = request(local_server, "GET", "/")
    assert status == 200
    assert b"Kundli" in body and b"Birth chart" in body
    assert b'name="dob"' in body and b'name="pob"' in body and b'name="tob"' in body
    assert b'<fieldset id="birth-fields" disabled>' in body
    assert b'id="chart-positions"' in body
    assert b'id="d1-grid"' in body
    assert b'id="chat-form"' in body
    assert b'id="month-calendar"' in body and b'id="language-switch"' in body
    assert b'id="about"' not in body and b"Advanced research tools" not in body and b'class="app-footer"' not in body
    assert b'id="services"' in body
    assert b'class="bottom-nav"' in body
    assert b'id="welcome-screen"' in body
    assert b'id="step-welcome"' in body
    assert b'id="step-language"' in body
    assert b'id="step-location"' in body
    assert b'id="allow-location"' in body
    assert b'id="month-calendar"' in body
    assert b'src="/calendar-ui.js"' in body
    assert b'About these calculations' not in body and b'Calculation details and limitations' not in body
    assert b'Local research preview' not in body
    assert b'No generated readings' not in body
    assert b'src="/chart-ui.js"' in body
    assert b'name="utc_offset"' not in body
    assert headers["Cache-Control"] == "no-store"
    assert headers["Set-Cookie"].startswith("jyotisha_visitor=") and "HttpOnly" in headers["Set-Cookie"] and "SameSite=Lax" in headers["Set-Cookie"]


def test_successful_kundli_keeps_only_birth_year_for_anonymous_analytics(local_server, monkeypatch):
    _, headers, _ = request(local_server, "GET", "/")
    cookie = headers["Set-Cookie"].split(";", 1)[0]
    monkeypatch.setattr(webapp, "birth_input_status", lambda *_: {"status": "experimental_chart", "chart": {}, "details": None})
    payload = json.dumps({"dob": "2000-06-15", "pob": "Test City", "tob": "12:00"})
    status, _, _ = request(local_server, "POST", "/api/birth-chart", payload,
                           {"Content-Type": "application/json", "Cookie": cookie})
    assert status == 200
    user = webapp.store.analytics.snapshot()["users"][0]
    assert user["birth_year"] == 2000 and user["generation_count"] == 1
    assert "2000-06-15" not in (webapp.store.data_dir() / "analytics.json").read_text()


def test_chakra_forecast_endpoint_returns_success_for_calculated_periods(local_server, monkeypatch):
    monkeypatch.setattr(webapp, "chakra_forecast_status", lambda *_: {
        "status": "ok", "sudarshana": [{"house": index + 1} for index in range(10)],
    })
    payload = json.dumps({"dob": "2000-06-15", "pob": "Test City", "tob": "12:00"})
    status, _, body = request(local_server, "POST", "/api/chakra-forecast", payload,
                              {"Content-Type": "application/json"})
    assert status == 200
    result = json.loads(body)
    assert result["status"] == "ok" and len(result["sudarshana"]) == 10


def test_panchang_uses_catalog_verified_gemini_city(local_server, monkeypatch):
    from jyotisha_ai import place_normalizer
    monkeypatch.setattr(place_normalizer.assistant, "provider", lambda: "gemini")
    monkeypatch.setattr(place_normalizer.assistant, "complete", lambda *a, **k: '{"city":"Bengaluru","country_code":"IN"}')
    place_normalizer._candidate_cache.clear()
    seen = []
    def calculate(payload, _root):
        seen.append(payload["place"])
        return {"status": "ok", "day": {"date": "2026-12-04"}}
    monkeypatch.setattr(webapp, "day_panchang_status", calculate)
    status, _, body = request(local_server, "POST", "/api/day-panchang",
                              json.dumps({"date": "2026-12-04", "place": "Near Bengaluru, IN"}),
                              {"Content-Type": "application/json"})
    assert status == 200 and seen == ["Bengaluru, IN"]
    assert json.loads(body)["place_resolution"] == {"used": "Bengaluru, IN", "source": "gemini_catalog_verified"}


def test_unknown_indian_panchang_gets_labelled_reference_not_birth_chart(local_server, monkeypatch):
    from jyotisha_ai import place_normalizer
    monkeypatch.setattr(place_normalizer.assistant, "provider", lambda: None)
    seen = []
    def calculate(payload, _root):
        seen.append(payload["place"])
        return {"status": "ok", "day": {"date": "2026-12-05"}}
    monkeypatch.setattr(webapp, "day_panchang_status", calculate)
    status, _, body = request(local_server, "POST", "/api/day-panchang",
                              json.dumps({"date": "2026-12-05", "place": "Unknown locality, IN"}),
                              {"Content-Type": "application/json"})
    assert status == 200 and seen == ["Delhi, IN"]
    assert json.loads(body)["place_resolution"] == {"used": "Delhi, IN", "source": "india_reference", "approximate": True}


def test_chakra_forecast_endpoint_calculates_a_real_birth_chart(local_server):
    payload = json.dumps({"dob": "1995-08-15", "pob": "Hyderabad, IN", "tob": "06:30"})
    status, _, body = request(local_server, "POST", "/api/chakra-forecast", payload,
                              {"Content-Type": "application/json"})
    result = json.loads(body)
    assert status == 200 and result["status"] == "ok"
    assert len(result["sudarshana"]) == 10
    assert len(result["sudarshana"][0]["rings"]) == 3


def test_chart_ui_script_is_local_and_served_with_no_cache(local_server):
    status, headers, body = request(local_server, "GET", "/chart-ui.js")
    assert status == 200
    assert headers["Content-Type"] == "application/javascript; charset=utf-8"
    assert headers["Cache-Control"] == "no-store"
    assert b"buildSouthIndianChart" in body
    assert b"answerChartQuestion" in body


def test_calendar_ui_script_is_local_and_served_with_no_cache(local_server):
    status, headers, body = request(local_server, "GET", "/calendar-ui.js")
    assert status == 200
    assert headers["Content-Type"] == "application/javascript; charset=utf-8"
    assert headers["Cache-Control"] == "no-store"
    assert b"monthCells" in body


def test_client_only_feature_usage_is_served_and_recorded(local_server):
    _, headers, page = request(local_server, "GET", "/")
    cookie = headers["Set-Cookie"].split(";", 1)[0]
    assert b'src="/usage.js"' in page
    assert b'src="/ad-tracking.js"' in page
    status, script_headers, script = request(local_server, "GET", "/usage.js")
    assert status == 200 and script_headers["Content-Type"] == "application/javascript; charset=utf-8"
    assert b"/api/usage" in script and b"/api/install" in script and b"numerology" in script
    status, script_headers, script = request(local_server, "GET", "/ad-tracking.js")
    assert status == 200 and script_headers["Content-Type"] == "application/javascript; charset=utf-8"
    assert b"/api/ad-event" in script and b"onRewardedVideoAdReward" in script
    status, _, body = request(local_server, "POST", "/api/usage", json.dumps({"feature": "numerology"}),
                              {"Content-Type": "application/json", "Cookie": cookie})
    assert status == 200 and json.loads(body) == {"ok": True}
    snapshot = webapp.store.analytics.snapshot()
    assert snapshot["feature_views"]["numerology"] == 1 and snapshot["users"][0]["usage"]["numerology"] == 1
    for _ in range(2):
        status, _, body = request(local_server, "POST", "/api/install", json.dumps({"platform": "android"}),
                                  {"Content-Type": "application/json", "Cookie": cookie})
        assert status == 200 and json.loads(body) == {"ok": True}
    snapshot = webapp.store.analytics.snapshot()
    assert snapshot["total_installs"] == 1 and snapshot["new_installs_today"] == 1
    for event in ("requested", "shown", "rewarded", "dismissed"):
        status, _, body = request(local_server, "POST", "/api/ad-event", json.dumps({"format": "rewarded", "event": event}),
                                  {"Content-Type": "application/json", "Cookie": cookie})
        assert status == 200 and json.loads(body) == {"ok": True}
    snapshot = webapp.store.analytics.snapshot()
    assert snapshot["ad_periods"]["7"]["rewarded"]["rewarded"] == 1
    assert request(local_server, "POST", "/api/usage", json.dumps({"feature": "unknown"}),
                   {"Content-Type": "application/json", "Cookie": cookie})[0] == 400
    assert request(local_server, "POST", "/api/install", json.dumps({"platform": "web"}),
                   {"Content-Type": "application/json", "Cookie": cookie})[0] == 400
    assert request(local_server, "POST", "/api/ad-event", json.dumps({"format": "video", "event": "watched"}),
                   {"Content-Type": "application/json", "Cookie": cookie})[0] == 400


def test_panchang_names_script_and_place_datalist_are_served(local_server):
    status, headers, body = request(local_server, "GET", "/panchang-names.js")
    assert status == 200
    assert headers["Content-Type"] == "application/javascript; charset=utf-8"
    assert headers["Cache-Control"] == "no-store"
    assert b"tithiName" in body and b"nakshatraName" in body
    status, _, page = request(local_server, "GET", "/")
    assert status == 200
    assert b'id="place-suggestions"' in page
    assert page.count(b'type="text" list="place-suggestions"') == 5
    assert b'id="relationship-form"' in page
    assert b'src="/panchang-names.js"' in page
    assert b'src="/app.js"' in page and b'href="/app.css"' in page
    status, headers, script = request(local_server, "GET", "/app.js")
    assert status == 200 and headers["Content-Type"] == "application/javascript; charset=utf-8"
    assert b"/api/nearby-place" in script and b"showPage('home')" in script and b"/api/month-calendar" in script
    status, headers, css = request(local_server, "GET", "/app.css")
    assert status == 200 and headers["Content-Type"] == "text/css; charset=utf-8" and b"--gold" in css
    assert b'href="#home"' in page and b'href="#top"' not in page
    assert b'id="day-panchang"' in page


def test_place_suggestions_endpoint_uses_approved_lookup(local_server, monkeypatch):
    def fake_suggestions(_root, query):
        assert query == "Test"
        return [{"label": "Test City, TC", "value": "Test City, TC"}]
    monkeypatch.setattr("jyotisha_ai.webapp.suggest_places", fake_suggestions)
    status, _, body = request(local_server, "POST", "/api/places",
        body=b'{"query":"Test"}', headers={"Content-Type": "application/json"})
    assert status == 200
    assert json.loads(body) == {"status": "ok", "suggestions": [
        {"label": "Test City, TC", "value": "Test City, TC"}]}


def test_place_suggestions_fail_closed_and_reject_extra_fields(local_server, monkeypatch):
    from jyotisha_ai.birth_resolution import BirthResolutionError
    monkeypatch.setattr("jyotisha_ai.webapp.suggest_places", lambda *_: (_ for _ in ()).throw(
        BirthResolutionError("approved catalog is missing")))
    status, _, body = request(local_server, "POST", "/api/places",
        body=b'{"query":"Test"}', headers={"Content-Type": "application/json"})
    assert status == 422
    assert json.loads(body)["suggestions"] is None
    status, _, body = request(local_server, "POST", "/api/places",
        body=b'{"query":"Test","dob":"2000-01-01"}',
        headers={"Content-Type": "application/json"})
    assert status == 400
    assert "only a place query" in json.loads(body)["error"]


def test_nearby_place_requires_coordinates_and_only_returns_candidate(local_server, monkeypatch):
    monkeypatch.setattr("jyotisha_ai.webapp.nearby_place", lambda _root, lat, lon: {
        "value": "Test City, TC", "distance_km": 2.0, "status": "approximate_nearby_city"
    } if (lat, lon) == (10.0, 20.0) else None)
    status, _, body = request(local_server, "POST", "/api/nearby-place",
        body=b'{"latitude":10.0,"longitude":20.0}', headers={"Content-Type": "application/json"})
    result = json.loads(body)
    assert status == 200
    assert result["candidate"]["value"] == "Test City, TC"
    assert "birth location" in result["message"]
    status, _, body = request(local_server, "POST", "/api/nearby-place",
        body=b'{"latitude":10.0,"longitude":20.0,"dob":"2000-01-01"}',
        headers={"Content-Type": "application/json"})
    assert status == 400


def test_second_server_cannot_bind_same_port(local_server):
    with pytest.raises(OSError):
        LocalServer(port=local_server.server_port)


def test_advanced_research_calculator_remains_available(local_server):
    status, _, body = request(local_server, "GET", "/research")
    assert status == 200
    assert b"Birth chart laboratory" in body


def test_birth_readiness_blocks_input_before_personal_data(local_server, monkeypatch):
    from jyotisha_ai.birth_resolution import BirthResolutionError
    def missing_catalog(_root):
        raise BirthResolutionError("approved catalog is missing")
    monkeypatch.setattr("jyotisha_ai.webapp._approved_catalog", missing_catalog)
    status, _, body = request(local_server, "GET", "/api/birth-readiness")
    result = json.loads(body)
    assert status == 503
    assert result["can_calculate"] is False
    assert "personal birth details" in result["message"]
    assert any("catalog" in blocker for blocker in result["blockers"])


def test_birth_readiness_reports_missing_catalog_in_empty_workspace(tmp_path):
    result = birth_chart_readiness(tmp_path)
    assert result["can_calculate"] is False
    assert any("catalog" in blocker for blocker in result["blockers"])


def test_an_unknown_birth_place_uses_the_india_reference_instead_of_failing(local_server, monkeypatch):
    monkeypatch.setattr("jyotisha_ai.place_normalizer.assistant.provider", lambda: None)
    for pob in ("Synthetic Test City", ""):
        payload = {"dob": "2000-01-01", "pob": pob, "tob": "12:00"}
        status, _, body = request(
            local_server, "POST", "/api/birth-chart", body=json.dumps(payload).encode(),
            headers={"Content-Type": "application/json"},
        )
        result = json.loads(body)
        assert status == 200 and result["chart"] is not None
        assert result["place_resolution"] == {"used": "Delhi, IN", "source": "india_reference", "approximate": True}
        assert "Synthetic Test City" not in body.decode()


def test_birth_chart_http_success_uses_chart_status(local_server, monkeypatch):
    monkeypatch.setattr("jyotisha_ai.webapp.birth_input_status", lambda *_: {
        "status": "experimental_chart", "chart": {"validation_status": "synthetic_mock"},
        "message": "Mocked response only",
    })
    status, _, body = request(
        local_server, "POST", "/api/birth-chart",
        body=b'{"dob":"2000-01-01","pob":"Test City","tob":"12:00"}',
        headers={"Content-Type": "application/json"},
    )
    assert status == 200
    assert json.loads(body)["chart"]["validation_status"] == "synthetic_mock"


def test_noon_indices_return_only_limited_calendar_fields(monkeypatch):
    calls = []
    def fake_birth(payload, root):
        calls.append(payload)
        return {
            "chart": {
                "panchanga_at_birth": {
                    "tithi_index": 3, "nakshatra_index": 17, "nakshatra_pada": 2,
                    "yoga_index": 4, "karana_half_tithi_index": 5,
                    "civil_weekday_index_sunday_first": 6,
                },
                "conventions": {"ephemeris": "synthetic-test-only"},
                "input": {"ayanamsha_id": "synthetic-test-only"},
                "positions": {"Moon": "must not be exported"},
            },
            "resolved_birth": {"place": {"name": "Test City"}, "local_datetime": "2000-01-01T12:00:00+00:00"},
        }
    monkeypatch.setattr("jyotisha_ai.webapp.birth_input_status", fake_birth)
    result = panchang_noon_status({"date": "2000-01-01", "place": "Test City"})
    assert calls == [{"dob": "2000-01-01", "pob": "Test City", "tob": "12:00"}]
    assert result["indices"]["tithi_index"] == 3
    assert "positions" not in result and "chart" not in result
    assert "sunrise" in result["message"]


def test_noon_indices_use_the_india_reference_for_an_unknown_place(local_server, monkeypatch):
    monkeypatch.setattr("jyotisha_ai.place_normalizer.assistant.provider", lambda: None)
    status, _, body = request(local_server, "POST", "/api/panchang-noon",
        body=b'{"date":"2000-01-01","place":"Synthetic Missing City"}',
        headers={"Content-Type": "application/json"})
    result = json.loads(body)
    assert status == 200 and result["indices"] is not None
    assert result["place_resolution"]["source"] == "india_reference"
    assert "chart" not in result
    with pytest.raises(ValueError, match="only date and place"):
        panchang_noon_status({"date": "2000-01-01", "place": "Test City", "tob": "12:00"})


def test_month_calendar_has_every_date_and_only_noon_indices(monkeypatch, tmp_path):
    from zoneinfo import ZoneInfo
    monkeypatch.setattr("jyotisha_ai.webapp._approved_catalog", lambda _root: tmp_path / "synthetic.zip")
    monkeypatch.setattr("jyotisha_ai.webapp._matching_places", lambda _path, _query: [{
        "name": "Test City", "country_code": "TC", "timezone": "Etc/UTC", "latitude": 0, "longitude": 0,
    }])
    monkeypatch.setattr("jyotisha_ai.webapp._pinned_zone", lambda _key: ZoneInfo("Etc/UTC"))
    monkeypatch.setattr("jyotisha_ai.webapp.validate_local_chart_runtime", lambda: None)
    monkeypatch.setattr("jyotisha_ai.webapp.true_lahiri_for_utc", lambda _moment: (0, 0))
    seen = []
    def fake_chart(moment, *_args):
        seen.append(moment)
        return {"panchanga_at_birth": {
            "tithi_index": 1, "nakshatra_index": 1, "nakshatra_pada": 1,
            "yoga_index": 1, "karana_half_tithi_index": 1,
            "civil_weekday_index_sunday_first": 1,
        }, "positions": {"Moon": "not for calendar export"}}
    monkeypatch.setattr("jyotisha_ai.webapp.calculate_chart", fake_chart)
    result = panchang_month_status({"year": 2000, "month": 2, "place": "Test City"}, tmp_path)
    assert result["status"] == "experimental_noon_month"
    assert len(result["days"]) == 29 and len(seen) == 29
    assert result["days"][0]["date"] == "2000-02-01"
    assert result["days"][-1]["date"] == "2000-02-29"
    assert len(result["today_local_date"]) == 10
    assert all(moment.hour == 12 for moment in seen)
    assert "positions" not in result["days"][0]
    assert "sunrise" in result["message"]


def test_month_calendar_rejects_invalid_range_and_fails_without_approved_data(tmp_path):
    with pytest.raises(ValueError, match="1970"):
        panchang_month_status({"year": 1969, "month": 1, "place": "Test City"}, tmp_path)
    with pytest.raises(ValueError, match="month"):
        panchang_month_status({"year": 2026, "month": 13, "place": "Test City"}, tmp_path)
    result = panchang_month_status({"year": 2026, "month": 10, "place": "Test City"}, tmp_path)
    assert result["status"] == "calculation_unavailable" and result["days"] is None


@pytest.mark.parametrize("payload", [
    {"dob": "2000-02-30", "pob": "Test City", "tob": "12:00"},
    {"dob": "2000-01-01", "pob": "Test City", "tob": "25:00"},
    {"dob": "2000-01-01", "pob": "", "tob": "12:00"},
    {"dob": "2000-01-01", "pob": "Test City", "tob": "12:00", "utc_offset": "+05:30"},
])
def test_invalid_three_input_request_returns_no_chart(payload):
    with pytest.raises(ValueError):
        birth_input_status(payload)


def test_status_reports_untrained_and_unverified(local_server):
    status, _, body = request(local_server, "GET", "/api/status")
    result = json.loads(body)
    assert status == 200
    assert result["ai_model_status"] == "not_trained"
    assert result["chart_validation_status"] == "limited_two_synthetic_case_comparison"
    assert result["predictions_available"] is False


def test_public_deployment_readiness_fails_closed(local_server):
    status, _, body = request(local_server, "GET", "/api/deployment-readiness")
    result = json.loads(body)
    assert status == 503
    assert result["public_deployment_ready"] is False
    assert result["supported_interface_languages"][0] == "en" and {"te", "hi", "ta", "ur"} <= set(result["supported_interface_languages"])
    assert result["reviewed_interface_languages"] == ["en"]
    assert result["arbitrary_language_support"] is False
    assert result["blockers"]


def test_unexpected_host_is_rejected(local_server):
    status, _, body = request(
        local_server, "GET", "/api/status", headers={"Host": "example.invalid"},
    )
    assert status == 403
    assert "knowledge_records" not in json.loads(body)


def test_lan_preview_accepts_only_explicit_private_ipv4_and_bounded_duration():
    for address in ("10.4.5.6", "172.16.1.2", "172.31.255.254", "192.168.1.35"):
        assert _validated_bind_host(address) == address
    for address in ("0.0.0.0", "8.8.8.8", "169.254.1.2", "172.32.1.2", "::1", "example.com"):
        with pytest.raises(ValueError, match="private IPv4"):
            _validated_bind_host(address)
    with pytest.raises(ValueError, match="duration"):
        serve(lan_minutes=0)
    with pytest.raises(ValueError, match="private LAN"):
        serve(lan_ip="127.0.0.1")


def test_lan_server_without_duration_does_not_start_shutdown_timer(monkeypatch):
    class FakeServer:
        lan_enabled = True
        server_port = 8766

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def serve_forever(self):
            return None

    monkeypatch.setattr(webapp, "LocalServer", lambda *_args, **_kwargs: FakeServer())
    monkeypatch.setattr(webapp, "Timer", lambda *_args, **_kwargs: pytest.fail("unexpected shutdown timer"))
    monkeypatch.setattr(webapp.assistant, "available", lambda: False)
    monkeypatch.setenv("JYOTISHA_LAN_PASSCODE", "synthetic-test-passcode-123")
    serve(port=8766, lan_ip="192.168.1.35")


def test_lan_preview_requires_passcode_for_every_route_and_preserves_origin_check(local_server):
    # Use loopback transport in tests; the same handler enforces LAN authentication.
    local_server.lan_enabled = True
    local_server.lan_passcode = "synthetic-test-passcode-123"
    status, headers, _ = request(local_server, "GET", "/")
    assert status == 401 and "Basic" in headers["WWW-Authenticate"]
    status, _, _ = request(local_server, "POST", "/api/places", body=b'{}', headers={"Content-Type": "application/json"})
    assert status == 401
    wrong = "Basic " + base64.b64encode(b"preview:wrong-code").decode()
    status, _, _ = request(local_server, "GET", "/", headers={"Authorization": wrong})
    assert status == 401
    token = "Basic " + base64.b64encode(b"preview:synthetic-test-passcode-123").decode()
    status, _, body = request(local_server, "GET", "/", headers={"Authorization": token})
    assert status == 200 and b"Kundli" in body
    status, _, _ = request(local_server, "POST", "/api/places", body=b'{}', headers={"Authorization": token, "Content-Type": "application/json", "Origin": "https://evil.example"})
    assert status == 403


def test_chart_requires_acknowledgement_and_provenance(monkeypatch):
    monkeypatch.setattr("jyotisha_ai.webapp.calculate_chart", lambda *args: pytest.fail("calculator called"))
    with pytest.raises(ValueError, match="acknowledge"):
        experimental_chart({})
    with pytest.raises(ValueError, match="sourced ayanamsha"):
        experimental_chart({"experimental_ack": True})


def test_invalid_chart_request_returns_no_chart(local_server):
    status, _, body = request(
        local_server, "POST", "/api/chart", body=b"{}",
        headers={"Content-Type": "application/json"},
    )
    assert status == 400
    assert "chart" not in json.loads(body)


def test_cross_origin_request_is_rejected(local_server):
    status, _, body = request(
        local_server, "POST", "/api/chart", body=b"",
        headers={"Content-Type": "application/json", "Origin": "https://untrusted.example"},
    )
    assert status == 403
    assert "chart" not in json.loads(body)


def test_oversized_body_is_rejected(local_server):
    status, _, _ = request(
        local_server, "POST", "/api/chart", body=b"",
        headers={"Content-Type": "application/json", "Content-Length": "8193"},
    )
    assert status == 413


def test_success_uses_existing_calculator_and_labels_output(monkeypatch):
    def fake_calculator(*args):
        return {"input": {}, "validation_status": "not_independently_benchmarked"}

    monkeypatch.setattr("jyotisha_ai.webapp.calculate_chart", fake_calculator)
    result = experimental_chart({
        "experimental_ack": True,
        "birth_datetime": "2000-01-01T12:00:00+00:00",
        "latitude": 0,
        "longitude": 0,
        "ayanamsha_degrees": 0,
        "ayanamsha_id": "synthetic-test",
        "ayanamsha_source": "synthetic test only",
    })
    assert result["input"]["ayanamsha_source"] == "synthetic test only"
    assert "no independently verified chart" in result["notice"]


def test_synthetic_chart_http_smoke_is_not_an_accuracy_benchmark(local_server):
    payload = {
        "experimental_ack": True,
        "birth_datetime": "2000-01-01T12:00:00+00:00",
        "latitude": 0,
        "longitude": 0,
        "ayanamsha_degrees": 0,
        "ayanamsha_id": "synthetic-zero-test",
        "ayanamsha_source": "synthetic arithmetic test, not Lahiri",
    }
    status, _, body = request(
        local_server, "POST", "/api/chart", body=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
    )
    result = json.loads(body)
    assert status == 200
    assert result["validation_status"] == "not_independently_benchmarked"
    assert len(result["positions"]) == 7
    assert result["input"]["ayanamsha_source"] == payload["ayanamsha_source"]


def test_day_panchang_endpoint_returns_sunrise_day_or_no_result(local_server):
    headers = {"Content-Type": "application/json"}
    status, _, body = request(local_server, "POST", "/api/day-panchang", json.dumps({"date": "2026-10-30", "place": "Bengaluru"}), headers)
    assert status == 200
    day = json.loads(body)["day"]
    assert day["status"] == "experimental_sunrise_day" and day["sunrise"].startswith("2026-10-30T06:")
    status, _, body = request(local_server, "POST", "/api/day-panchang", json.dumps({"date": "2026-06-21", "place": "Murmansk, RU"}), headers)
    assert status == 422 and json.loads(body)["day"] is None
    status, _, _ = request(local_server, "POST", "/api/day-panchang", json.dumps({"date": "2026-10-30"}), headers)
    assert status == 400


def test_locales_bundle_is_served_with_english_first_and_all_languages(local_server):
    status, headers, body = request(local_server, "GET", "/locales.js")
    assert status == 200 and headers["Content-Type"] == "application/javascript; charset=utf-8"
    text = body.decode("utf-8")
    assert text.index("registry.en =") < text.index("registry.te =")
    for code in ("hi", "ta", "kn", "ml", "mr", "bn", "gu", "pa", "or", "as", "ur", "ne", "sa", "kok", "mai"):
        assert f"registry.{code} =" in text
    status, _, page = request(local_server, "GET", "/")
    assert b'src="/locales.js"' in page and page.index(b"/locales.js") < page.index(b"/calendar-ui.js")


def test_month_calendar_endpoint_marks_sunrise_tithis_and_rejects_bad_input(local_server):
    headers = {"Content-Type": "application/json"}
    status, _, body = request(local_server, "POST", "/api/month-calendar", json.dumps({"year": 2026, "month": 10, "place": "Bengaluru"}), headers)
    assert status == 200
    month = json.loads(body)
    assert month["status"] == "experimental_sunrise_month" and len(month["days"]) == 31
    assert month["days"][29]["date"] == "2026-10-30" and month["days"][29]["tithi_index"] == 20  # Krishna Panchami at sunrise
    assert all(1 <= day["tithi_index"] <= 30 and 1 <= day["nakshatra_index"] <= 27 for day in month["days"])
    assert [day["date"][-2:] for day in month["days"] if day["tithi_index"] in (15, 30)] == ["10", "26"]  # Amavasya, Purnima
    status, _, _ = request(local_server, "POST", "/api/month-calendar", json.dumps({"year": 1969, "month": 1, "place": "Bengaluru"}), headers)
    assert status == 400
    status, _, _ = request(local_server, "POST", "/api/month-calendar", json.dumps({"year": 2026, "month": 10}), headers)
    assert status == 400


def test_month_calendar_includes_festivals_and_gazetted_holidays(local_server):
    headers = {"Content-Type": "application/json"}
    status, _, body = request(local_server, "POST", "/api/month-calendar", json.dumps({"year": 2026, "month": 11, "place": "Bengaluru"}), headers)
    assert status == 200
    month = json.loads(body)
    events = {event["key"]: event for event in month["events"]}
    assert events["diwali"]["date"] == "2026-11-08" and events["diwali"]["holiday"] is True
    assert events["dhanteras"]["holiday"] is False
    assert all(event["date"].startswith("2026-11") for event in month["events"])
    assert "can differ by a day" in month["message"]


def test_assistant_is_off_without_a_key_and_validates_and_calls_claude_with_one(monkeypatch):
    import io
    from jyotisha_ai import assistant

    monkeypatch.setenv("JYOTISHA_ASSISTANT_PROVIDER", "offline")
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    assert assistant.ask_status({"question": "q", "language": "en", "facts": ["Lagna: Leo"]}) == {"status": "unconfigured"}
    monkeypatch.setenv("JYOTISHA_ASSISTANT_PROVIDER", "anthropic")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    for bad in ({"question": "", "language": "en", "facts": ["x"]}, {"question": "q", "language": "xx", "facts": ["x"]}, {"question": "q", "language": "en", "facts": []}, {"question": "q", "language": "en", "facts": [1]}):
        with pytest.raises(ValueError):
            assistant.ask_status(bad)
    seen = {}

    class Reply(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    def fake_urlopen(request, timeout):
        seen["body"] = json.loads(request.data)
        seen["key"] = request.get_header("X-api-key")
        return Reply(json.dumps({"content": [{"type": "text", "text": "answer"}]}).encode())

    monkeypatch.setattr(assistant.urllib.request, "urlopen", fake_urlopen)
    result = assistant.ask_status({"question": "naa dabbu ela undi", "language": "te", "facts": ["Lagna: Leo"]})
    assert result == {"answer": "answer"}
    assert seen["key"] == "test-key" and "Telugu" in seen["body"]["system"]
    assert "naa dabbu ela undi" in seen["body"]["messages"][-1]["content"] and "Lagna: Leo" in seen["body"]["system"]
    monkeypatch.setattr(assistant.urllib.request, "urlopen", lambda *a, **k: (_ for _ in ()).throw(OSError("down")))
    assert assistant.ask_status({"question": "q", "language": "en", "facts": ["x"]}) == {"status": "unavailable"}


def test_ask_endpoint_reports_unconfigured_when_no_key(local_server, monkeypatch):
    monkeypatch.setenv("JYOTISHA_ASSISTANT_PROVIDER", "offline")
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    body = json.dumps({"question": "q", "language": "en", "facts": ["x"]})
    status, _, data = request(local_server, "POST", "/api/ask", body, {"Content-Type": "application/json"})
    assert status == 200 and json.loads(data) == {"status": "unconfigured"}
    status, _, data = request(local_server, "GET", "/api/birth-readiness")
    assert json.loads(data)["assistant_available"] is False


def test_assistant_key_can_come_from_a_dotenv_file(tmp_path, monkeypatch):
    from jyotisha_ai import assistant

    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.setenv("JYOTISHA_ASSISTANT_PROVIDER", "anthropic")
    (tmp_path / ".env").write_text("OTHER=1\nANTHROPIC_API_KEY='from-file'\n", encoding="utf-8")
    monkeypatch.chdir(tmp_path)
    assert assistant._api_key() == "from-file" and assistant.available()


def test_gemini_assistant_uses_server_side_key_and_localized_chart_facts(monkeypatch):
    import io
    from jyotisha_ai import assistant

    monkeypatch.setenv("JYOTISHA_ASSISTANT_PROVIDER", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "test-gemini-key")
    monkeypatch.setenv("JYOTISHA_GEMINI_MODEL", "gemini-3.5-flash-lite")
    seen = {}

    def fake_urlopen(request, timeout):
        seen["url"] = request.full_url
        seen["key"] = request.get_header("X-goog-api-key")
        seen["body"] = json.loads(request.data)
        return io.BytesIO(json.dumps({"candidates": [{"content": {"parts": [{"text": "తెలుగు సమాధానం"}]}}]}).encode())

    monkeypatch.setattr(assistant.urllib.request, "urlopen", fake_urlopen)
    result = assistant.ask_status({"question": "naa lagna enti?", "language": "te", "facts": ["Lagna: Leo"]})
    assert result == {"answer": "తెలుగు సమాధానం"}
    assert seen["url"] == "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent"
    assert seen["key"] == "test-gemini-key"
    assert "Telugu" in seen["body"]["system_instruction"]["parts"][0]["text"]
    assert "naa lagna enti?" in seen["body"]["contents"][-1]["parts"][0]["text"]
    assert "Lagna: Leo" in seen["body"]["system_instruction"]["parts"][0]["text"]
    monkeypatch.setenv("JYOTISHA_GEMINI_MODEL", "bad/model")
    with pytest.raises(ValueError, match="invalid Gemini model"):
        assistant.ask_status({"question": "q", "language": "en", "facts": ["x"]})
    monkeypatch.setenv("JYOTISHA_GEMINI_MODEL", "gemini-3.5-flash-lite")
    monkeypatch.setattr(assistant.urllib.request, "urlopen", lambda *a, **k: (_ for _ in ()).throw(OSError("down")))
    assert assistant.ask_status({"question": "q", "language": "en", "facts": ["x"]}) == {"status": "unavailable"}
    monkeypatch.setattr(assistant.urllib.request, "urlopen", lambda *a, **k: io.BytesIO(b'{"candidates": []}'))
    assert assistant.ask_status({"question": "q", "language": "en", "facts": ["x"]}) == {"status": "unavailable"}


def test_assistant_requires_an_explicit_choice_when_both_provider_keys_exist(monkeypatch):
    from jyotisha_ai import assistant

    monkeypatch.setattr(assistant, "_setting", lambda name: __import__("os").environ.get(name, "").strip())
    monkeypatch.delenv("JYOTISHA_ASSISTANT_PROVIDER", raising=False)
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-anthropic")
    monkeypatch.setenv("GEMINI_API_KEY", "test-gemini")
    assert assistant.provider() is None
    monkeypatch.setenv("JYOTISHA_ASSISTANT_PROVIDER", "gemini")
    assert assistant.provider() == "gemini"


def test_generate_image_needs_its_own_provider_and_key_independent_of_the_chat_provider(monkeypatch):
    import io
    from jyotisha_ai import assistant

    monkeypatch.delenv("JYOTISHA_IMAGE_PROVIDER", raising=False)
    monkeypatch.setenv("JYOTISHA_ASSISTANT_PROVIDER", "anthropic")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-anthropic-key")
    monkeypatch.setenv("GEMINI_API_KEY", "test-gemini-key")   # a Gemini key alone is not enough without the choice below
    assert assistant.generate_image("a prompt") is None
    assert "No image provider" in assistant.LAST_ERROR["text"]

    monkeypatch.setenv("JYOTISHA_IMAGE_PROVIDER", "gemini")
    monkeypatch.setenv("JYOTISHA_GEMINI_IMAGE_MODEL", "gemini-2.5-flash-image")
    seen = {}

    def fake_urlopen(request, timeout):
        seen["url"] = request.full_url
        seen["key"] = request.get_header("X-goog-api-key")
        seen["body"] = json.loads(request.data)
        return io.BytesIO(json.dumps({"candidates": [{"content": {"parts": [
            {"inlineData": {"mimeType": "image/png", "data": "ZmFrZQ=="}}]}}]}).encode())

    monkeypatch.setattr(assistant.urllib.request, "urlopen", fake_urlopen)
    result = assistant.generate_image("draw a thing")
    assert result == ("image/png", "ZmFrZQ==")
    assert seen["url"] == "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent"
    assert seen["key"] == "test-gemini-key"
    assert seen["body"]["contents"][0]["parts"][0]["text"] == "draw a thing"
    assert seen["body"]["generationConfig"]["responseModalities"] == ["IMAGE"]

    monkeypatch.setattr(assistant.urllib.request, "urlopen", lambda *a, **k: io.BytesIO(b'{"candidates": [{"content": {"parts": [{"text": "no image"}]}}]}'))
    assert assistant.generate_image("draw a thing") is None
    monkeypatch.setattr(assistant.urllib.request, "urlopen", lambda *a, **k: (_ for _ in ()).throw(OSError("down")))
    assert assistant.generate_image("draw a thing") is None


def test_generate_image_with_fal_flux_downloads_and_base64_encodes_the_result(monkeypatch):
    import io
    from jyotisha_ai import assistant

    monkeypatch.setenv("JYOTISHA_IMAGE_PROVIDER", "fal")
    monkeypatch.setenv("FAL_API_KEY", "test-fal-key")
    seen = {}

    def fake_urlopen(request, timeout):
        if isinstance(request, str):   # the follow-up GET to download the image bytes
            seen["image_url"] = request

            class Headers:
                def get_content_type(self):
                    return "image/png"

            response = io.BytesIO(b"\x89PNG\r\n\x1a\n" + b"\x00" * 20)
            response.headers = Headers()
            return response
        seen["url"] = request.full_url
        seen["auth"] = request.get_header("Authorization")
        seen["body"] = json.loads(request.data)
        return io.BytesIO(json.dumps({"images": [{"url": "https://fal.media/files/fake.png"}]}).encode())

    monkeypatch.setattr(assistant.urllib.request, "urlopen", fake_urlopen)
    mime, data = assistant.generate_image("draw a thing")
    assert mime == "image/png"
    import base64
    assert base64.b64decode(data).startswith(b"\x89PNG")
    assert seen["url"] == "https://fal.run/fal-ai/flux/schnell"
    assert seen["auth"] == "Key test-fal-key"
    assert seen["body"]["prompt"] == "draw a thing"
    assert seen["image_url"] == "https://fal.media/files/fake.png"

    monkeypatch.setattr(assistant.urllib.request, "urlopen", lambda *a, **k: io.BytesIO(b'{"images": []}'))
    assert assistant.generate_image("draw a thing") is None
    assert "No image" in assistant.LAST_ERROR["text"]


def test_generate_image_with_black_forest_labs_polls_until_ready_then_downloads_the_result(monkeypatch):
    import io
    from jyotisha_ai import assistant

    monkeypatch.setenv("JYOTISHA_IMAGE_PROVIDER", "bfl")
    monkeypatch.setenv("BFL_API_KEY", "test-bfl-key")
    monkeypatch.setattr(assistant.time, "sleep", lambda seconds: None)   # no real waiting in the test
    seen = {"polls": 0}

    def fake_urlopen(request, timeout):
        if isinstance(request, str):   # the follow-up GET to download the image bytes
            seen["image_url"] = request

            class Headers:
                def get_content_type(self):
                    return "image/jpeg"

            response = io.BytesIO(b"\xff\xd8\xff" + b"\x00" * 20)
            response.headers = Headers()
            return response
        if request.get_method() == "GET":   # polling for the result
            seen["poll_url"] = request.full_url
            seen["poll_key"] = request.get_header("X-key")
            seen["polls"] += 1
            if seen["polls"] == 1:
                return io.BytesIO(json.dumps({"id": "task-1", "status": "Pending"}).encode())
            if seen["polls"] == 2:
                return io.BytesIO(json.dumps({"id": "task-1", "status": "Generating"}).encode())   # also in-progress, not a failure
            return io.BytesIO(json.dumps({"id": "task-1", "status": "Ready", "result": {"sample": "https://bfl.example/result.jpg"}}).encode())
        seen["url"] = request.full_url
        seen["key"] = request.get_header("X-key")
        seen["body"] = json.loads(request.data)
        return io.BytesIO(json.dumps({"id": "task-1", "polling_url": "https://api.bfl.ai/v1/get_result?id=task-1"}).encode())

    monkeypatch.setattr(assistant.urllib.request, "urlopen", fake_urlopen)
    mime, data = assistant.generate_image("draw a thing")
    assert mime == "image/jpeg"
    import base64
    assert base64.b64decode(data).startswith(b"\xff\xd8\xff")
    assert seen["url"] == "https://api.bfl.ai/v1/flux-3-image-klein"
    assert seen["key"] == "test-bfl-key"
    assert seen["body"] == {"prompt": "draw a thing"}
    assert seen["poll_url"] == "https://api.bfl.ai/v1/get_result?id=task-1"
    assert seen["poll_key"] == "test-bfl-key"
    assert seen["polls"] == 3   # Pending, then Generating, then Ready
    assert seen["image_url"] == "https://bfl.example/result.jpg"
    # Editing a photo (the palm lines): the same API, with the photo sent along as input_image.
    seen["polls"] = 0
    mime, _data = assistant.edit_image("draw the lines", ("image/jpeg", "UEhPVE8="))
    assert mime == "image/jpeg" and seen["body"] == {"prompt": "draw the lines", "input_image": "UEhPVE8="}
    monkeypatch.setenv("JYOTISHA_BFL_EDIT_MODEL", "flux-kontext-pro")
    seen["polls"] = 0
    assistant.edit_image("draw the lines", ("image/jpeg", "UEhPVE8="))
    assert seen["url"] == "https://api.bfl.ai/v1/flux-kontext-pro"

    def failing_reply(request, timeout):
        if isinstance(request, str):
            raise AssertionError("must not try to download an image when generation failed")
        if request.get_method() == "GET":
            return io.BytesIO(json.dumps({"id": "task-2", "status": "Error"}).encode())
        return io.BytesIO(json.dumps({"id": "task-2", "polling_url": "https://api.bfl.ai/v1/get_result?id=task-2"}).encode())

    monkeypatch.setattr(assistant.urllib.request, "urlopen", failing_reply)
    assert assistant.generate_image("draw a thing") is None
    assert "Error" in assistant.LAST_ERROR["text"]


def test_gemini_key_and_provider_can_come_from_ignored_dotenv(tmp_path, monkeypatch):
    from jyotisha_ai import assistant

    monkeypatch.delenv("JYOTISHA_ASSISTANT_PROVIDER", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    (tmp_path / ".env").write_text("JYOTISHA_ASSISTANT_PROVIDER=gemini\nGEMINI_API_KEY='test-file-key'\n", encoding="utf-8")
    monkeypatch.chdir(tmp_path)
    assert assistant.provider() == "gemini"
    assert assistant._setting("GEMINI_API_KEY") == "test-file-key"


def test_assistant_continues_the_conversation_from_history(monkeypatch):
    import io
    from jyotisha_ai import assistant

    monkeypatch.setenv("JYOTISHA_ASSISTANT_PROVIDER", "anthropic")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    seen = {}

    class Reply(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    def fake_urlopen(request, timeout):
        seen["body"] = json.loads(request.data)
        return Reply(json.dumps({"content": [{"type": "text", "text": "ok"}]}).encode())

    monkeypatch.setattr(assistant.urllib.request, "urlopen", fake_urlopen)
    history = [{"role": "user", "text": "how is my week"}, {"role": "assistant", "text": "Namaskaram, it looks steady."}]
    result = assistant.ask_status({"question": "can I start new work", "language": "te", "facts": ["Lagna: Leo"], "history": history})
    assert result == {"answer": "ok"}
    messages = seen["body"]["messages"]
    assert [m["role"] for m in messages] == ["user", "assistant", "user"] and messages[-1]["content"] == "can I start new work"
    assert "Lagna: Leo" in seen["body"]["system"] and "never say hello" in seen["body"]["system"]
    for bad in ([{"role": "system", "text": "x"}], [{"role": "user", "text": ""}], [{"role": "user", "text": "x"}] * 13, "no"):
        with pytest.raises(ValueError):
            assistant.ask_status({"question": "q", "language": "en", "facts": ["x"], "history": bad})


def test_assistant_answers_in_the_app_language_script_even_when_the_user_types_roman_letters(monkeypatch):
    import io
    from jyotisha_ai import assistant

    monkeypatch.setenv("JYOTISHA_ASSISTANT_PROVIDER", "anthropic")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    systems, answers = [], iter(["Vivaham gurinchi chala mandhi adugutharu", "మీ వివాహం వచ్చే ఏడాది రెండో అర్ధభాగంలో జరిగే అవకాశం ఉంది"])

    class Reply(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    def fake_urlopen(request, timeout):
        systems.append(json.loads(request.data)["system"])
        return Reply(json.dumps({"content": [{"type": "text", "text": next(answers)}]}).encode())

    monkeypatch.setattr(assistant.urllib.request, "urlopen", fake_urlopen)
    result = assistant.ask_status({"question": "Naku pelli epudu aitadi", "language": "te", "facts": ["Lagna: Leo"]})
    assert assistant.in_language(result["answer"], "te")                      # the Roman-letter reply was retried
    assert len(systems) == 2 and "not in Telugu script" in systems[1] and "not in Telugu script" not in systems[0]
    assert "ALWAYS reply in Telugu" in systems[0] and "Tinglish" not in systems[0]


def test_transit_facts_count_the_slow_planets_from_lagna_and_moon_and_reach_the_prompt(monkeypatch):
    import io
    from datetime import date
    from jyotisha_ai import assistant

    facts = ["Lagna: Leo", "Moon sign (Janma Rashi): Cancer"]
    lines = assistant.transit_facts(facts, date(2026, 11, 16))
    assert lines[0].startswith("Transit now (fast planets): Moon in ") and "Venus in " in lines[0]
    assert [line.split(" in ")[0] for line in lines[1:]] == ["Transit now: Jupiter", "Transit now: Saturn", "Transit now: Rahu", "Transit now: Ketu"]
    assert "Saturn in Pisces (house 8 from Lagna, house 9 from Moon)" in lines[2] and "Aries from about" in lines[2]
    assert assistant.transit_facts(["Lagna: unknown"]) == []

    monkeypatch.setenv("JYOTISHA_ASSISTANT_PROVIDER", "anthropic")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    seen = {}

    class Reply(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    def fake_urlopen(request, timeout):
        seen["system"] = json.loads(request.data)["system"]
        return Reply(json.dumps({"content": [{"type": "text", "text": "ఇది ఒక సమాధానం"}]}).encode())

    monkeypatch.setattr(assistant.urllib.request, "urlopen", fake_urlopen)
    assistant.ask_status({"question": "naku pelli epudu", "language": "te", "facts": facts})
    assert "Transit now: Jupiter" in seen["system"] and "Lagna: Leo" in seen["system"]


def test_rate_limiter_blocks_over_the_limit_and_recovers_after_the_window():
    from jyotisha_ai.webapp import RateLimiter

    limiter = RateLimiter()
    assert all(limiter.allow("a", 3, 60.0, now=t) for t in (0.0, 1.0, 2.0))
    assert not limiter.allow("a", 3, 60.0, now=3.0)
    assert limiter.allow("b", 3, 60.0, now=3.0)          # other clients are unaffected
    assert limiter.allow("a", 3, 60.0, now=61.0)          # the oldest hit has aged out


@pytest.fixture
def public_server():
    server = LocalServer(port=0, bind_host="127.0.0.1", public=True, allowed_hosts=("app.example.com", "127.0.0.1"), trust_proxy=True, ask_daily_limit=1000)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield server
    finally:
        server.shutdown()
        thread.join(timeout=3)
        server.server_close()


def test_public_mode_checks_hosts_origins_health_privacy_and_security_headers(public_server):
    status, _, body = request(public_server, "GET", "/healthz", headers={"Host": "anything.invalid"})
    assert status == 200 and json.loads(body) == {"ok": True}
    status, _, _ = request(public_server, "GET", "/", headers={"Host": "evil.example.net"})
    assert status == 403
    status, headers, body = request(public_server, "GET", "/", headers={"Host": "app.example.com", "X-Forwarded-Proto": "https"})
    assert status == 200 and headers.get("Strict-Transport-Security", "").startswith("max-age=")
    status, _, body = request(public_server, "GET", "/privacy", headers={"Host": "app.example.com"})
    assert status == 200 and b"Privacy and terms" in body and b"{{CONTACT}}" not in body and b"GeoNames" in body
    payload = json.dumps({"question": "q", "language": "en", "facts": ["x"]})
    same = {"Content-Type": "application/json", "Host": "app.example.com", "Origin": "https://app.example.com"}
    other = {"Content-Type": "application/json", "Host": "app.example.com", "Origin": "https://evil.example.net"}
    assert request(public_server, "POST", "/api/ask", payload, other)[0] == 403
    assert request(public_server, "POST", "/api/ask", payload, same)[0] in (200, 422)


def test_public_mode_rate_limits_each_visitor_separately_and_the_assistant_more_tightly(public_server, monkeypatch):
    from jyotisha_ai import assistant

    monkeypatch.setattr(assistant, "_setting", lambda name: "")   # never reach a real provider from a unit test
    payload = json.dumps({"question": "q", "language": "en", "facts": ["x"]})

    def post(ip):
        return request(public_server, "POST", "/api/ask", payload, {"Content-Type": "application/json", "Host": "app.example.com", "X-Forwarded-For": ip})[0]

    statuses = [post("203.0.113.5") for _ in range(10)]
    assert statuses[:8] == [200] * 8 and statuses[8:] == [429, 429]
    assert post("198.51.100.9") == 200        # a different visitor is not blocked


def test_installable_app_files_are_served_with_correct_types(local_server):
    status, headers, body = request(local_server, "GET", "/manifest.webmanifest", headers={"Host": f"127.0.0.1:{local_server.server_port}"})
    manifest = json.loads(body)
    assert status == 200 and headers["Content-Type"].startswith("application/manifest+json")
    assert manifest["display"] == "standalone" and manifest["start_url"] == "/" and {icon["sizes"] for icon in manifest["icons"]} == {"192x192", "512x512"}
    for icon in manifest["icons"]:
        status, headers, data = request(local_server, "GET", icon["src"])
        assert status == 200 and headers["Content-Type"] == "image/png" and data[:8] == b"\x89PNG\r\n\x1a\n"
        width, height = int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big")
        assert f"{width}x{height}" == icon["sizes"]
    status, headers, body = request(local_server, "GET", "/sw.js")
    assert status == 200 and headers["Content-Type"].startswith("application/javascript") and b"addEventListener('fetch'" in body and b"/api/" in body
    status, headers, body = request(local_server, "GET", "/")
    assert b'rel="manifest"' in body and b"apple-touch-icon" in body
    csp = headers["Content-Security-Policy"]
    assert "manifest-src 'self'" in csp and "worker-src 'self'" in csp and "img-src 'self'" in csp


def test_asset_links_appear_only_when_the_android_wrapper_is_configured(local_server, monkeypatch):
    for name in ("JYOTISHA_ANDROID_PACKAGE", "JYOTISHA_ANDROID_SHA256"):
        monkeypatch.delenv(name, raising=False)
    assert request(local_server, "GET", "/.well-known/assetlinks.json")[0] == 404
    fingerprint = ":".join(["AB"] * 32)
    monkeypatch.setenv("JYOTISHA_ANDROID_PACKAGE", "com.example.jyotisha")
    monkeypatch.setenv("JYOTISHA_ANDROID_SHA256", fingerprint)
    status, _, body = request(local_server, "GET", "/.well-known/assetlinks.json")
    target = json.loads(body)[0]["target"]
    assert status == 200 and target["package_name"] == "com.example.jyotisha" and target["sha256_cert_fingerprints"] == [fingerprint]
    monkeypatch.setenv("JYOTISHA_ANDROID_SHA256", "not-a-fingerprint")
    assert request(local_server, "GET", "/.well-known/assetlinks.json")[0] == 404


def test_finished_panchang_results_are_cached_and_the_cache_expires_and_stays_bounded(monkeypatch):
    from jyotisha_ai import webapp
    from jyotisha_ai.webapp import TTLCache

    cache = TTLCache(max_entries=2, ttl_seconds=10.0)
    cache.put("a", 1, now=0.0); cache.put("b", 2, now=1.0)
    assert cache.get("a", now=5.0) == 1
    cache.put("c", 3, now=6.0)                    # over the limit: the oldest entry goes
    assert cache.get("a", now=6.5) is None and cache.get("b", now=6.5) == 2
    assert cache.get("b", now=11.5) is None       # expired

    calls = []
    real = webapp.day_panchang
    monkeypatch.setattr(webapp, "_RESULT_CACHE", TTLCache())
    monkeypatch.setattr(webapp, "day_panchang", lambda *args: calls.append(args) or real(*args))
    first = webapp.day_panchang_status({"date": "2026-10-31", "place": "Bengaluru, IN"})
    again = webapp.day_panchang_status({"date": "2026-10-31", "place": " bengaluru, in "})
    assert first["day"] is not None and again is first and len(calls) == 1
    other = webapp.day_panchang_status({"date": "2026-11-01", "place": "Bengaluru, IN"})
    assert other["day"]["date"] == "2026-11-01" and len(calls) == 2
    with pytest.raises(ValueError):
        webapp.day_panchang_status({"date": 5, "place": "Bengaluru, IN"})


def test_ads_are_off_by_default_and_switch_on_only_with_a_valid_adsense_id(local_server, monkeypatch):
    monkeypatch.delenv("JYOTISHA_ADSENSE_CLIENT", raising=False)
    status, headers, body = request(local_server, "GET", "/privacy")
    assert b"do not run advertising" in body and b"AdSense" not in body
    assert "googlesyndication" not in headers["Content-Security-Policy"]
    assert request(local_server, "GET", "/ads.txt")[0] == 404
    assert json.loads(request(local_server, "GET", "/api/birth-readiness")[2])["adsense_client"] is None

    monkeypatch.setenv("JYOTISHA_ADSENSE_CLIENT", "not-an-id")           # malformed ids are ignored
    assert request(local_server, "GET", "/ads.txt")[0] == 404

    monkeypatch.setenv("JYOTISHA_ADSENSE_CLIENT", "ca-pub-1234567890123456")
    status, _, body = request(local_server, "GET", "/ads.txt")
    assert status == 200 and body == b"google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n"
    status, headers, body = request(local_server, "GET", "/privacy")
    assert b"Google AdSense" in body and b"do not run advertising" not in body and b"{{ADS_ITEM}}" not in body
    csp = headers["Content-Security-Policy"]
    assert "https://pagead2.googlesyndication.com" in csp and "frame-src" in csp and "default-src 'none'" in csp
    assert json.loads(request(local_server, "GET", "/api/birth-readiness")[2])["adsense_client"] == "ca-pub-1234567890123456"


def test_razorpay_checkout_is_allowed_by_csp_only_once_razorpay_is_actually_configured(local_server, monkeypatch):
    for name in ("JYOTISHA_PAYMENTS_PROVIDER", "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "JYOTISHA_ADSENSE_CLIENT"):
        monkeypatch.delenv(name, raising=False)
    status, headers, _ = request(local_server, "GET", "/privacy")
    csp = headers["Content-Security-Policy"]
    assert "razorpay" not in csp, "no Razorpay CSP exception while payments are off: nothing to allow"

    monkeypatch.setenv("JYOTISHA_PAYMENTS_PROVIDER", "razorpay")
    monkeypatch.setenv("RAZORPAY_KEY_ID", "rzp_test_abc123")
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", "shh")
    status, headers, _ = request(local_server, "GET", "/privacy")
    csp = headers["Content-Security-Policy"]
    # Without these, the browser silently blocks checkout.razorpay.com/v1/checkout.js: the "pay instead" button
    # just does nothing, with no visible error, while the server-side order is still created successfully.
    assert "script-src" in csp and "https://checkout.razorpay.com" in csp
    assert "connect-src" in csp and "https://api.razorpay.com" in csp
    assert "frame-src" in csp and "https://checkout.razorpay.com" in csp
    assert "default-src 'none'" in csp   # the rest of the policy stays strict

    # Both ad and payment exceptions must coexist in one policy, not clobber each other.
    monkeypatch.setenv("JYOTISHA_ADSENSE_CLIENT", "ca-pub-1234567890123456")
    status, headers, _ = request(local_server, "GET", "/privacy")
    csp = headers["Content-Security-Policy"]
    assert "https://pagead2.googlesyndication.com" in csp and "https://checkout.razorpay.com" in csp
    assert csp.count("frame-src") == 1   # one combined directive, not two conflicting ones


def test_privacy_page_names_the_developer_and_the_reporting_route_and_readiness_exposes_a_valid_contact(local_server, monkeypatch):
    monkeypatch.delenv("JYOTISHA_DEVELOPER", raising=False)
    monkeypatch.setenv("JYOTISHA_CONTACT", "help@example.com")
    _, _, body = request(local_server, "GET", "/privacy")
    assert b"developed and operated by Samanvitha" in body and b"Report this answer" in body and b"AI-generated" in body and b"Anonymous usage measurement" in body and b"{{DEVELOPER}}" not in body
    assert json.loads(request(local_server, "GET", "/api/birth-readiness")[2])["contact_email"] == "help@example.com"
    monkeypatch.setenv("JYOTISHA_CONTACT", "not an email <script>")
    assert json.loads(request(local_server, "GET", "/api/birth-readiness")[2])["contact_email"] is None
    monkeypatch.setenv("JYOTISHA_DEVELOPER", "Test <b>Studio</b>")
    _, _, body = request(local_server, "GET", "/privacy")
    assert b"Test &lt;b&gt;Studio&lt;/b&gt;" in body


def test_refund_policy_is_public_and_has_clear_timelines(local_server, monkeypatch):
    monkeypatch.setenv("JYOTISHA_DEVELOPER", "Example Operator")
    monkeypatch.setenv("JYOTISHA_CONTACT", "refunds@example.com")
    status, headers, body = request(local_server, "GET", "/refund")
    assert status == 200 and headers["Content-Type"] == "text/html; charset=utf-8"
    assert b"Refund and cancellation policy" in body and b"Example Operator" in body
    assert b"refunds@example.com" in body and b"7 calendar days" in body and b"5 business days" in body
    assert b"{{CONTACT}}" not in body and b"{{DEVELOPER}}" not in body
    assert b'href="/privacy"' in body


def test_pricing_page_lists_every_paid_item_at_its_real_price(local_server, monkeypatch):
    monkeypatch.setenv("JYOTISHA_DEVELOPER", "Example Operator")
    monkeypatch.setenv("JYOTISHA_CONTACT", "help@example.com")
    monkeypatch.setenv("JYOTISHA_PRICE_UNLOCK_RS", "12")
    status, headers, body = request(local_server, "GET", "/pricing")
    page = body.decode("utf-8")
    assert status == 200 and headers["Content-Type"] == "text/html; charset=utf-8"
    for product in webapp.play_billing.PRODUCTS.values():   # the same catalogue the app sells from
        assert f"{html.escape(product['title'])}</td><td class=\"price\">₹{product['price_rs']}" in page
    assert "Unlock one reading (instead of watching an ad)</td><td class=\"price\">₹12" in page
    assert "Example Operator" in page and "help@example.com" in page and "{{" not in page
    assert 'href="/refund"' in page and 'href="/privacy"' in page


def test_app_ads_switch_defaults_off_and_turns_on_with_test_or_real_banner_ids(local_server, monkeypatch):
    for name in ("JYOTISHA_APP_ADS", "JYOTISHA_ADMOB_BANNER_ID", "JYOTISHA_ADMOB_TESTING", "JYOTISHA_ADSENSE_CLIENT", "JYOTISHA_ADMOB_INTERSTITIAL_ID"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("JYOTISHA_ONBOARDING_ADS", "0")      # the welcome-step ads have their own test below
    monkeypatch.setenv("JYOTISHA_ONBOARDING_BANNER", "0")   # so has the ad box on the welcome steps
    for feature in ("TAROT", "PALM", "RASHIPHAL", "LIFEGUIDE", "SIGNMATCH", "PARTNER"):
        monkeypatch.setenv(f"JYOTISHA_REWARDED_{feature}", "0")    # the result ads have their own test below
    readiness = lambda: json.loads(request(local_server, "GET", "/api/birth-readiness")[2])["app_ads"]
    assert readiness() is None
    monkeypatch.setenv("JYOTISHA_APP_ADS", "0")
    assert readiness() is None
    monkeypatch.setenv("JYOTISHA_APP_ADS", "1")
    assert readiness() == {"enabled": True, "banner_id": "ca-app-pub-3940256099942544/6300978111", "testing": True,
                           "reports_interstitial_id": "ca-app-pub-3940256099942544/1033173712"}   # Google's test units
    status, headers, body = request(local_server, "GET", "/privacy")
    assert b"Google AdMob" in body and b"do not run advertising" not in body and "googlesyndication" not in headers["Content-Security-Policy"]
    monkeypatch.setenv("JYOTISHA_ADMOB_BANNER_ID", "ca-app-pub-1234567890123456/1234567890")
    assert readiness() == {"enabled": True, "banner_id": "ca-app-pub-1234567890123456/1234567890", "testing": False,
                           "reports_interstitial_id": "ca-app-pub-3940256099942544/1033173712"}
    monkeypatch.setenv("JYOTISHA_ADMOB_INTERSTITIAL_ID", "ca-app-pub-1234567890123456/9999999999")
    assert readiness()["reports_interstitial_id"] == "ca-app-pub-1234567890123456/9999999999"
    monkeypatch.setenv("JYOTISHA_ADMOB_TESTING", "1")
    assert readiness()["testing"] is True
    monkeypatch.setenv("JYOTISHA_ADMOB_BANNER_ID", "not-a-unit")                    # a malformed unit never reaches the app
    assert readiness()["banner_id"] == "ca-app-pub-3940256099942544/6300978111"


def test_welcome_step_ads_are_on_by_default_and_can_be_switched_off(local_server, monkeypatch):
    for name in ("JYOTISHA_APP_ADS", "JYOTISHA_ONBOARDING_ADS", "JYOTISHA_ADMOB_INTERSTITIAL_ID", "JYOTISHA_ADMOB_BANNER_ID", "JYOTISHA_ADMOB_TESTING"):
        monkeypatch.delenv(name, raising=False)
    config = lambda: json.loads(request(local_server, "GET", "/api/birth-readiness")[2])["app_ads"]
    assert config() is None                                              # no ads at all while the master switch is off
    monkeypatch.setenv("JYOTISHA_APP_ADS", "1")
    assert config()["onboarding_interstitial_id"] == "ca-app-pub-3940256099942544/1033173712"   # Google's test unit until one is set
    monkeypatch.setenv("JYOTISHA_ADMOB_INTERSTITIAL_ID", "ca-app-pub-1234567890123456/9999999999")
    assert config()["onboarding_interstitial_id"] == "ca-app-pub-1234567890123456/9999999999"
    monkeypatch.setenv("JYOTISHA_ONBOARDING_ADS", "0")
    assert "onboarding_interstitial_id" not in config()


def test_watch_an_ad_to_see_the_reading_is_on_for_tarot_palm_and_rashiphal_and_can_be_switched_off(local_server, monkeypatch):
    for name in ("JYOTISHA_APP_ADS", "JYOTISHA_REWARDED_TAROT", "JYOTISHA_REWARDED_PALM", "JYOTISHA_REWARDED_RASHIPHAL",
                 "JYOTISHA_REWARDED_LIFEGUIDE", "JYOTISHA_REWARDED_SIGNMATCH", "JYOTISHA_REWARDED_MOON", "JYOTISHA_REWARDED_NUMBERS",
                 "JYOTISHA_REWARDED_PARTNER", "JYOTISHA_REWARDED_KUNDLI", "JYOTISHA_REWARDED_CHAT", "JYOTISHA_ADMOB_REWARDED_ID"):
        monkeypatch.delenv(name, raising=False)
    config = lambda: json.loads(request(local_server, "GET", "/api/birth-readiness")[2])["app_ads"]
    assert config() is None                                                  # never without the app-ads master switch
    monkeypatch.setenv("JYOTISHA_APP_ADS", "1")
    assert config()["rewarded"] == {"tarot": True, "palm": True, "rashiphal": True, "lifeguide": True, "signmatch": True, "partner": True}   # Moon and Numerology are off until switched on
    assert config()["rewarded_id"] == "ca-app-pub-3940256099942544/5224354917"   # Google's test unit until one is set
    monkeypatch.setenv("JYOTISHA_REWARDED_MOON", "1")
    monkeypatch.setenv("JYOTISHA_REWARDED_RASHIPHAL", "0")
    monkeypatch.setenv("JYOTISHA_REWARDED_PARTNER", "0")
    assert config()["rewarded"] == {"tarot": True, "palm": True, "lifeguide": True, "signmatch": True, "moon": True}
    for feature in ("TAROT", "PALM", "LIFEGUIDE", "SIGNMATCH", "MOON"):
        monkeypatch.setenv(f"JYOTISHA_REWARDED_{feature}", "0")
    assert "rewarded" not in config() and "rewarded_id" not in config()


def test_rewarded_and_interstitial_ads_are_separate_switches_under_the_app_ads_master_switch(local_server, monkeypatch):
    for name in ("JYOTISHA_APP_ADS", "JYOTISHA_REWARDED_KUNDLI", "JYOTISHA_ADMOB_REWARDED_ID", "JYOTISHA_INTERSTITIAL", "JYOTISHA_ADMOB_INTERSTITIAL_ID", "JYOTISHA_ADMOB_BANNER_ID", "JYOTISHA_ADMOB_TESTING"):
        monkeypatch.delenv(name, raising=False)
    for name in ("JYOTISHA_REWARDED_TAROT", "JYOTISHA_REWARDED_PALM", "JYOTISHA_REWARDED_RASHIPHAL", "JYOTISHA_REWARDED_LIFEGUIDE", "JYOTISHA_REWARDED_SIGNMATCH", "JYOTISHA_REWARDED_PARTNER", "JYOTISHA_ONBOARDING_ADS"):
        monkeypatch.setenv(name, "0")
    config = lambda: json.loads(request(local_server, "GET", "/api/birth-readiness")[2])["app_ads"]
    monkeypatch.setenv("JYOTISHA_REWARDED_KUNDLI", "1")
    assert config() is None                                              # the master switch is still off
    monkeypatch.delenv("JYOTISHA_REWARDED_KUNDLI")
    monkeypatch.setenv("JYOTISHA_APP_ADS", "1")
    assert "rewarded_id" not in config() and "interstitial_id" not in config()   # banner only by default
    monkeypatch.setenv("JYOTISHA_REWARDED_KUNDLI", "1")
    monkeypatch.setenv("JYOTISHA_ADMOB_REWARDED_ID", "ca-app-pub-1234567890123456/1234567890")
    monkeypatch.setenv("JYOTISHA_INTERSTITIAL", "1")
    result = config()
    assert result["rewarded_id"] == "ca-app-pub-1234567890123456/1234567890" and result["rewarded_free_minutes"] == 10
    assert result["interstitial_id"] == "ca-app-pub-3940256099942544/1033173712"      # no own unit yet: Google's test interstitial
    assert result["interstitial_every"] == 4 and result["interstitial_gap_seconds"] == 180
    monkeypatch.setenv("JYOTISHA_ADMOB_REWARDED_ID", "bad")
    assert config()["rewarded_id"] == "ca-app-pub-3940256099942544/5224354917"       # a malformed unit falls back to the test unit


def test_chat_allowance_switch_sets_free_and_bonus_question_counts(local_server, monkeypatch):
    for name in ("JYOTISHA_APP_ADS", "JYOTISHA_REWARDED_KUNDLI", "JYOTISHA_REWARDED_CHAT", "JYOTISHA_CHAT_FREE_QUESTIONS", "JYOTISHA_CHAT_BONUS_QUESTIONS", "JYOTISHA_ADMOB_REWARDED_ID"):
        monkeypatch.delenv(name, raising=False)
    for feature in ("TAROT", "PALM", "RASHIPHAL", "LIFEGUIDE", "SIGNMATCH", "PARTNER"):
        monkeypatch.setenv(f"JYOTISHA_REWARDED_{feature}", "0")         # the result ads have their own test
    monkeypatch.setenv("JYOTISHA_APP_ADS", "1")
    config = lambda: json.loads(request(local_server, "GET", "/api/birth-readiness")[2])["app_ads"]
    assert "chat_free_questions" not in config() and "rewarded_id" not in config()
    monkeypatch.setenv("JYOTISHA_REWARDED_CHAT", "1")
    result = config()
    assert result["chat_free_questions"] == 10 and result["chat_bonus_questions"] == 5 and result["rewarded_id"] == "ca-app-pub-3940256099942544/5224354917"
    assert "rewarded_kundli" not in result                                    # the Kundli ad is its own switch
    monkeypatch.setenv("JYOTISHA_CHAT_FREE_QUESTIONS", "7"); monkeypatch.setenv("JYOTISHA_CHAT_BONUS_QUESTIONS", "300")
    result = config()
    assert result["chat_free_questions"] == 7 and result["chat_bonus_questions"] == 5          # out-of-range falls back to the default
    monkeypatch.setenv("JYOTISHA_REWARDED_KUNDLI", "1")
    assert config()["rewarded_kundli"] is True


def test_download_page_serves_the_android_app_only_when_it_has_been_published(tmp_path):
    downloads = tmp_path / "downloads"
    downloads.mkdir()
    server = LocalServer(port=0, root=tmp_path)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        status, _, body = request(server, "GET", "/download")
        assert status == 200 and b"not available yet" in body and b"{{SIZE}}" not in body
        assert request(server, "GET", "/download/jyotisha.apk")[0] == 404
        (downloads / "jyotisha.apk").write_bytes(b"PK\x03\x04" + b"x" * 2_500_000)
        (downloads / "VERSION").write_text("1.0.4", encoding="utf-8")
        status, _, body = request(server, "GET", "/download")
        assert status == 200 and b"2.5 MB" in body and b"Version 1.0.4" in body and b'href="/download/jyotisha.apk"' in body
        status, headers, data = request(server, "GET", "/download/jyotisha.apk")
        assert status == 200 and headers["Content-Type"] == "application/vnd.android.package-archive"
        assert "attachment" in headers["Content-Disposition"] and data[:4] == b"PK\x03\x04" and len(data) == 2_500_004
    finally:
        server.shutdown()
        thread.join(timeout=3)
        server.server_close()


def test_download_serves_the_latest_github_release_when_configured(tmp_path, monkeypatch):
    monkeypatch.setenv("JYOTISHA_APK_RELEASE_REPO", "owner/repo")
    monkeypatch.setattr(webapp, "_latest_apk_release", lambda repo: {"version": "1.1.9", "size": 8_100_000})
    server = LocalServer(port=0, root=tmp_path)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        status, _, body = request(server, "GET", "/download")
        assert status == 200 and b"Version 1.1.9" in body and b"8.1 MB" in body
        status, headers, _ = request(server, "GET", "/download/jyotisha.apk")
        assert status == 302 and headers["Location"] == "https://github.com/owner/repo/releases/latest/download/jyotisha.apk"
        monkeypatch.setattr(webapp, "_latest_apk_release", lambda repo: None)    # GitHub unreachable: the page still works
        status, _, body = request(server, "GET", "/download")
        assert status == 200 and b"Version latest" in body
    finally:
        server.shutdown()
        thread.join(timeout=3)
        server.server_close()


def test_download_serves_the_release_apk_from_this_domain_and_keeps_one_copy(tmp_path, monkeypatch):
    import io
    monkeypatch.setenv("JYOTISHA_APK_RELEASE_REPO", "owner/repo")
    apk = b"PK\x03\x04" + b"a" * 1000
    release = {"version": "1.0.11", "size": len(apk), "url": "https://github.com/owner/repo/releases/download/v1.0.11/jyotisha.apk"}
    monkeypatch.setattr(webapp, "_latest_apk_release", lambda repo: release)
    fetched = []

    class Reply(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return False

    def urlopen(request, timeout=0):
        fetched.append(request.full_url)
        return Reply(apk)

    monkeypatch.setattr(webapp.urllib.request, "urlopen", urlopen)
    server = LocalServer(port=0, root=tmp_path)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        for _ in range(2):
            status, headers, data = request(server, "GET", "/download/jyotisha.apk")
            assert status == 200 and data == apk and "attachment" in headers["Content-Disposition"]
        assert fetched == [release["url"]]                                   # copied from GitHub once
        apk = b"PK\x03\x04" + b"b" * 900                                      # a newer release replaces the copy
        release.update(version="1.0.12", size=len(apk), url="https://github.com/owner/repo/releases/download/v1.0.12/jyotisha.apk")
        assert request(server, "GET", "/download/jyotisha.apk")[2] == apk
        assert sorted(p.name for p in (webapp.store.data_dir() / "apk").glob("*.apk")) == ["jyotisha-1.0.12.apk"]
        release.update(version="1.0.13", url="https://example.com/evil.apk")   # only this repo's GitHub releases are trusted
        status, headers, _ = request(server, "GET", "/download/jyotisha.apk")
        assert status == 302 and headers["Location"].startswith("https://github.com/owner/repo/")
    finally:
        server.shutdown()
        thread.join(timeout=3)
        server.server_close()


def test_app_ads_txt_lists_the_admob_publisher_from_the_ad_units(tmp_path, monkeypatch):
    server = LocalServer(port=0, root=tmp_path)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        assert request(server, "GET", "/app-ads.txt")[0] == 404                     # nothing configured yet
        monkeypatch.setenv("JYOTISHA_ADMOB_PUBLISHER", "pub-5500721504193090")
        status, headers, body = request(server, "GET", "/app-ads.txt")
        assert status == 200 and body == b"google.com, pub-5500721504193090, DIRECT, f08c47fec0942fa0\n"
        monkeypatch.setenv("JYOTISHA_ADMOB_BANNER_ID", "ca-app-pub-5500721504193090/1234567890")   # same publisher: one line
        assert request(server, "GET", "/app-ads.txt")[2].count(b"google.com") == 1
    finally:
        server.shutdown()
        thread.join(timeout=3)
        server.server_close()


def test_the_ad_when_the_app_opens_is_off_until_switched_on(local_server, monkeypatch):
    for name in ("JYOTISHA_LAUNCH_AD", "JYOTISHA_ADMOB_INTERSTITIAL_ID", "JYOTISHA_ADMOB_BANNER_ID", "JYOTISHA_ADMOB_TESTING"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("JYOTISHA_APP_ADS", "1")
    config = lambda: json.loads(request(local_server, "GET", "/api/birth-readiness")[2])["app_ads"]
    assert "launch_interstitial_id" not in config()
    monkeypatch.setenv("JYOTISHA_LAUNCH_AD", "1")
    assert config()["launch_interstitial_id"] == "ca-app-pub-3940256099942544/1033173712"


def test_daily_spotlight_is_default_and_hourly_reminders_can_be_enabled(local_server, monkeypatch):
    for name in ("JYOTISHA_TEASER_HOURS", "JYOTISHA_TEASER_FROM", "JYOTISHA_TEASER_TO"):
        monkeypatch.delenv(name, raising=False)
    teasers = lambda: json.loads(request(local_server, "GET", "/api/birth-readiness")[2])["teasers"]
    assert teasers() is None
    spotlight = lambda: json.loads(request(local_server, "GET", "/api/birth-readiness")[2])["daily_spotlight"]
    assert spotlight() == {"on": True, "hour": 12, "minute": 30}
    monkeypatch.setenv("JYOTISHA_DAILY_SPOTLIGHT_HOUR", "16")
    assert spotlight()["hour"] == 16
    monkeypatch.setenv("JYOTISHA_TEASER_HOURS", "3")
    monkeypatch.setenv("JYOTISHA_TEASER_FROM", "10")
    assert teasers() == {"every_hours": 3, "from": 10, "to": 21}
    monkeypatch.setenv("JYOTISHA_TEASER_HOURS", "0")
    assert teasers() is None


def test_the_ad_box_on_the_welcome_steps_is_on_by_default(local_server, monkeypatch):
    monkeypatch.delenv("JYOTISHA_ONBOARDING_BANNER", raising=False)
    monkeypatch.setenv("JYOTISHA_APP_ADS", "1")
    config = lambda: json.loads(request(local_server, "GET", "/api/birth-readiness")[2])["app_ads"]
    assert config()["onboarding_banner"] is True
    monkeypatch.setenv("JYOTISHA_ONBOARDING_BANNER", "0")
    assert "onboarding_banner" not in config()


def test_payments_are_off_by_default_and_appear_in_readiness_once_configured(local_server, monkeypatch):
    for name in ("JYOTISHA_PAYMENTS_PROVIDER", "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "JYOTISHA_PRICE_CHAT_BONUS_RS", "JYOTISHA_PRICE_UNLOCK_RS"):
        monkeypatch.delenv(name, raising=False)
    payments = lambda: json.loads(request(local_server, "GET", "/api/birth-readiness")[2])["payments"]
    assert payments() is None
    monkeypatch.setenv("JYOTISHA_PAYMENTS_PROVIDER", "razorpay")
    monkeypatch.setenv("RAZORPAY_KEY_ID", "rzp_test_abc123")
    assert payments() is None            # key id alone is not enough; the secret is required too
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", "shh")
    configured = payments()
    assert configured["key_id"] == "rzp_test_abc123" and configured["chat_bonus_rs"] == 9 and configured["unlock_rs"] == 9
    assert configured["provider"] == "razorpay"   # Play Billing is off, so Razorpay also sells the named products
    assert configured["products"]["tarot_detailed"]["price_rs"] == 9
    monkeypatch.setenv("JYOTISHA_PRICE_UNLOCK_RS", "14")
    assert payments()["unlock_rs"] == 14


def test_disabling_paid_ai_questions_uses_the_ad_backed_chat_mode(monkeypatch):
    monkeypatch.setattr(webapp.play_billing, "enabled", lambda: True)
    monkeypatch.setattr(webapp.play_billing, "product_enabled", lambda key: False)
    assert webapp._paid_questions_on() is False


def test_google_play_and_razorpay_can_be_published_together(monkeypatch):
    monkeypatch.setattr(webapp.play_billing, "enabled", lambda: True)
    monkeypatch.setattr(webapp.play_billing, "public_config", lambda: {
        "provider": "google_play", "products": {"tarot_detailed": {"price_rs": 5}}
    })
    monkeypatch.setattr(webapp.payments, "enabled", lambda: True)
    monkeypatch.setattr(webapp.payments, "key_id", lambda: "rzp_test_abc123")
    monkeypatch.setattr(webapp.payments, "price_paise", lambda feature: {"chat_bonus": 900, "unlock": 700}[feature])
    assert webapp._payments_config() == {
        "provider": "google_play", "products": {"tarot_detailed": {"price_rs": 5}},
        "key_id": "rzp_test_abc123", "chat_bonus_rs": 9, "unlock_rs": 7,
    }


def test_payment_endpoints_create_a_real_order_and_verify_the_signature(local_server, monkeypatch):
    import io
    monkeypatch.setenv("JYOTISHA_PAYMENTS_PROVIDER", "razorpay")
    monkeypatch.setenv("RAZORPAY_KEY_ID", "rzp_test_abc123")
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", "my-secret")

    def fake_urlopen(req, timeout=0):
        return io.BytesIO(json.dumps({"id": "order_abc123"}).encode())

    monkeypatch.setattr(webapp.payments.urllib.request, "urlopen", fake_urlopen)
    status, _, body = request(local_server, "POST", "/api/payment/create-order", json.dumps({"feature": "unlock"}), {"Content-Type": "application/json"})
    result = json.loads(body)
    assert status == 200 and result["status"] == "ok" and result["order_id"] == "order_abc123" and result["amount"] == 900

    import hashlib, hmac
    genuine = hmac.new(b"my-secret", b"order_abc123|pay_xyz", hashlib.sha256).hexdigest()
    status, _, body = request(local_server, "POST", "/api/payment/verify",
        json.dumps({"order_id": "order_abc123", "payment_id": "pay_xyz", "signature": genuine, "feature": "unlock"}), {"Content-Type": "application/json"})
    assert status == 200 and json.loads(body) == {"status": "ok", "feature": "unlock"}
    # A duplicate callback is valid but cannot inflate successful-payment or revenue totals.
    status, _, body = request(local_server, "POST", "/api/payment/verify",
        json.dumps({"order_id": "order_abc123", "payment_id": "pay_xyz", "signature": genuine, "feature": "unlock"}), {"Content-Type": "application/json"})
    assert status == 200 and json.loads(body) == {"status": "ok", "feature": "unlock"}
    status, _, body = request(local_server, "POST", "/api/payment/verify",
        json.dumps({"order_id": "order_abc123", "payment_id": "pay_xyz", "signature": "0" * 64, "feature": "unlock"}), {"Content-Type": "application/json"})
    assert status == 200 and json.loads(body) == {"status": "invalid"}
    metrics = webapp.store.analytics.snapshot()["payment_periods"]["7"]
    assert metrics["orders"] == 1 and metrics["successful"] == 1 and metrics["failed"] == 1
    assert metrics["revenue_paise"] == 900 and metrics["features"]["unlock"]["successful"] == 1
    assert len(metrics["transactions"]) == 1 and metrics["transactions"][0]["feature"] == "unlock"
    assert metrics["transactions"][0]["provider"] == "razorpay"
    assert metrics["transactions"][0]["user_id"] == "Unavailable"


def test_payment_endpoints_also_sell_a_named_product_through_razorpay_when_play_billing_is_off(local_server, monkeypatch):
    import hashlib
    import hmac
    import io
    monkeypatch.setenv("JYOTISHA_PAYMENTS_PROVIDER", "razorpay")
    monkeypatch.setenv("RAZORPAY_KEY_ID", "rzp_test_abc123")
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", "my-secret")

    monkeypatch.setattr(webapp.payments.urllib.request, "urlopen", lambda req, timeout=0: io.BytesIO(json.dumps({"id": "order_palm1"}).encode()))
    status, _, body = request(local_server, "POST", "/api/payment/create-order",
        json.dumps({"product_id": "palm_detailed", "context_id": "2026-01-01-right"}), {"Content-Type": "application/json"})
    result = json.loads(body)
    assert status == 200 and result == {"status": "ok", "order_id": "order_palm1", "amount": 900, "currency": "INR", "key_id": "rzp_test_abc123"}

    genuine = hmac.new(b"my-secret", b"order_palm1|pay_1", hashlib.sha256).hexdigest()
    status, _, body = request(local_server, "POST", "/api/payment/verify",
        json.dumps({"order_id": "order_palm1", "payment_id": "pay_1", "signature": genuine, "product_id": "palm_detailed", "context_id": "2026-01-01-right"}),
        {"Content-Type": "application/json"})
    assert status == 200 and json.loads(body) == {"status": "ok", "product_id": "palm_detailed", "context_id": "2026-01-01-right", "already_verified": False}

    metrics = webapp.store.analytics.snapshot()["payment_periods"]["7"]
    assert metrics["orders"] == 1 and metrics["successful"] == 1
    assert metrics["revenue_paise"] == 900 and metrics["features"]["palm_detailed"]["successful"] == 1
    assert metrics["transactions"][0]["provider"] == "razorpay"


def test_varshphal_and_prashna_endpoints_return_annual_and_now_charts():
    from jyotisha_ai.webapp import prashna_status, varshphal_status
    result = varshphal_status({"dob": "1990-06-15", "pob": "Hyderabad, IN", "tob": "10:30", "year": 2026})
    assert result["status"] == "ok"
    annual = result["varshphal"]
    assert annual["moment_local"].startswith("2026-06-15")
    assert annual["age"] == 36 and annual["muntha"]["rashi_index"] == result["natal_lagna"]  # 36 completed years: back to the birth Lagna
    assert set(annual["planets"]) >= {"Sun", "Moon", "Saturn", "Rahu"}
    with pytest.raises(ValueError):
        varshphal_status({"dob": "1990-06-15", "pob": "Hyderabad, IN", "tob": "10:30", "year": "2026"})
    now = prashna_status({"place": "Hyderabad, IN"})
    assert now["status"] == "ok" and 1 <= now["prashna"]["lagna"]["rashi_index"] <= 12


def test_year_transits_list_slow_planet_signs_through_the_year():
    from jyotisha_ai.yearly import year_transits
    result = year_transits(2027)["transits"]
    assert [run["sign"] for run in result["Saturn"]] == [12, 1, 12]      # Saturn enters Aries in June 2027, then retrogrades back
    assert result["Saturn"][1]["start"].startswith("2027-06")
    assert result["Rahu"] == [{"sign": 10, "start": "2027-01-01", "end": "2027-12-31"}]
    for runs in result.values():
        assert runs[0]["start"] == "2027-01-01" and runs[-1]["end"] == "2027-12-31"
    with pytest.raises(ValueError):
        year_transits(1900)


def test_identical_month_requests_in_flight_share_one_calculation(monkeypatch):
    import threading
    import time
    from jyotisha_ai import webapp
    calls = []

    def slow_month(base, year, month, place):
        calls.append((year, month))
        time.sleep(0.2)
        return {"status": "experimental_sunrise_month", "days": [], "year": year, "month": month}

    monkeypatch.setattr(webapp, "month_calendar", slow_month)
    payload = {"year": 2031, "month": 7, "place": "Single Flight Town, IN"}
    results = []
    threads = [threading.Thread(target=lambda: results.append(webapp.month_calendar_status(dict(payload)))) for _ in range(4)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert calls == [(2031, 7)] and len(results) == 4 and all(result["month"] == 7 for result in results)
    assert webapp._IN_FLIGHT == {}

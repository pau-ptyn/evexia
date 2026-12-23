import pytest


@pytest.mark.parametrize("origin", [None, "null", "https://evil.example", "http://localhost:5173.evil.example"])
def test_changes_need_our_origin(browser, origin):
    r = browser(origin).post("/api/auth/logout")
    assert (r.status_code, r.json()["error"]["code"]) == (403, "bad_origin")


def test_our_origin_and_reads_pass(browser):
    assert browser().post("/api/auth/logout").status_code == 204
    assert browser("https://evil.example").get("/api/health").status_code == 200


def test_telegram_webhook_is_exempt(browser):
    r = browser(None).post("/api/telegram/webhook", json={})
    assert r.status_code != 403 or r.json()["error"]["code"] != "bad_origin"
    assert browser(None).post("/api/telegram/link").json()["error"]["code"] == "bad_origin"


def test_the_android_app_is_ours(browser):
    """It is not a web page, so it sends no Origin. Another web page cannot send this header."""
    app = {"X-Evexia-App": "android"}
    assert browser(None).post("/api/auth/logout", headers=app).status_code == 204
    assert browser("https://evil.example").post("/api/auth/logout", headers=app).status_code == 403
    assert browser(None).post("/api/auth/logout").status_code == 403


def test_other_pages_may_not_ask_to_send_the_app_header(browser):
    r = browser("https://evil.example").options("/api/auth/logout", headers={
        "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "x-evexia-app"})
    assert "access-control-allow-origin" not in r.headers


@pytest.mark.parametrize("value", ["", "ios", "Android", "android2", "android, android", "true"])
def test_a_wrong_app_header_is_refused(browser, value):
    r = browser(None).post("/api/auth/logout", headers={"X-Evexia-App": value})
    assert (r.status_code, r.json()["error"]["code"]) == (403, "bad_origin")


@pytest.mark.parametrize("origin", ["", "null", "https://evil.example", "https://localhost", "http://localhost:5173/"])
def test_the_app_header_does_not_excuse_a_wrong_origin(browser, origin):
    r = browser(None).post("/api/auth/logout", headers={"Origin": origin, "X-Evexia-App": "android"})
    assert (r.status_code, r.json()["error"]["code"]) == (403, "bad_origin")


OURS, EVIL = "http://localhost:5173", "https://evil.example"


@pytest.mark.parametrize("extra", [{}, {"X-Evexia-App": "android"}])
@pytest.mark.parametrize("origins", [
    (OURS, EVIL),
    (EVIL, OURS),
    (EVIL, EVIL),
])
def test_repeated_origin_headers_are_refused(browser, origins, extra):
    headers = [("Origin", o) for o in origins] + list(extra.items())
    r = browser(None).post("/api/auth/logout", headers=headers)
    if r.request.headers.get_list("origin") != list(origins):
        pytest.fail("The test did not send both headers.")  # not an AssertionError, so never an expected failure
    assert r.status_code == 403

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

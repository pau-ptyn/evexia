import json
import logging
from datetime import UTC, datetime
from types import SimpleNamespace

import httpx
import pytest

from app.rewards import mail

KEY = "re_fake_key_for_tests"


def day(date, points, **amounts):
    return {"date": date, "steps": 0, "squats": 0, "push_ups": 0, "plank_seconds": 0, "points": points, **amounts}


def request(**changes):
    fields = dict(
        id=7, pesos=100, points=1000, status="asked", note=None, qr=b"secret picture", emailed_at=None,
        asked_at=datetime(2026, 12, 24, 17, 5, tzinfo=UTC),
        proof={"earned": 1250, "spent_before": 200, "days": [
            day("2026-12-24", 20, steps=8450, squats=40, push_ups=1, plank_seconds=75),
            day("2026-12-22", 3, steps=3100),
        ]},
    )
    return SimpleNamespace(**fields | changes)


@pytest.fixture
def config(monkeypatch):
    values = SimpleNamespace(app_env="test", owner_email="owner@example.com", resend_api_key=KEY,
                             mail_from="Evexia <onboarding@resend.dev>")
    monkeypatch.setattr(mail, "settings", lambda: values)
    return values


@pytest.fixture
def resend(monkeypatch, config):
    """resend(handler) answers in place of Resend and gives the list of calls. Nothing leaves this computer."""

    def use(handler=lambda r: httpx.Response(200, json={"id": "abc"})):
        seen = []

        def answer(r):
            seen.append(r)
            return handler(r)

        monkeypatch.setattr(mail, "_http", lambda: httpx.Client(transport=httpx.MockTransport(answer)))
        return seen

    return use


def fail(error):
    def handler(r):
        raise error(f"failed with {r.headers['authorization']}")

    return handler


def test_sends_the_request_to_the_owner(resend):
    seen = resend()
    assert mail.send_request(request(), "pau@example.com") is True
    [r] = seen
    assert (r.method, str(r.url)) == ("POST", "https://api.resend.com/emails")
    assert r.headers["authorization"] == f"Bearer {KEY}"
    assert r.headers["user-agent"]  # Resend refuses a call without it
    body = json.loads(r.read())
    assert set(body) == {"from", "to", "subject", "text"}
    assert body["from"] == "Evexia <onboarding@resend.dev>"
    assert body["to"] == ["owner@example.com"]
    assert body["subject"] == "Evexia: \u20b1100 reward request from pau@example.com"


def test_the_text_says_everything_but_the_qr_code(resend):
    seen = resend()
    mail.send_request(request(), "pau@example.com")
    text = json.loads(seen[0].read())["text"]
    assert "pau@example.com asked for \u20b1100 for 1,000 points." in text
    assert "December 25, 2026, 1:05 AM (Manila time)" in text
    assert "1,250 points" in text and "200 points" in text
    assert "Thu, Dec 24: 20 points (8,450 steps, 40 squats, 1 push-up, 75 seconds of plank)" in text
    assert "Tue, Dec 22: 3 points (3,100 steps)" in text
    assert "Settings, Reward requests" in text and "Evexia sends no money" in text
    assert "secret picture" not in text


def test_a_repeat_has_the_same_key_and_the_same_body(resend):
    seen = resend()
    mail.send_request(request(), "pau@example.com")
    mail.send_request(request(), "pau@example.com")
    mail.send_request(request(id=8), "pau@example.com")
    keys = [r.headers["idempotency-key"] for r in seen]
    assert keys[0] == keys[1] != keys[2]
    assert seen[0].read() == seen[1].read()


@pytest.mark.parametrize("name", ["owner_email", "resend_api_key"])
def test_no_call_without_the_settings(resend, config, name):
    seen = resend()
    setattr(config, name, "")
    assert mail.send_request(request(), "pau@example.com") is False
    assert seen == []


def test_tests_can_never_reach_resend(config, monkeypatch):
    monkeypatch.setattr(httpx.Client, "send", lambda *a, **k: pytest.fail("a real call"))
    assert mail.send_request(request(), "pau@example.com") is False


def test_new_lines_cannot_add_a_header(resend, config):
    seen = resend()
    config.mail_from = "Evexia <onboarding@resend.dev>\r\nBcc: a@example.com"
    assert mail.send_request(request(), "pau@example.com\r\nBcc: b@example.com\u2028x") is True
    body = json.loads(seen[0].read())
    for value in (body["from"], body["subject"]):
        assert len(value.splitlines()) == 1
    assert not any(line.startswith("Bcc") for line in body["text"].splitlines())


def test_a_broken_owner_address_gets_nothing(resend, config):
    seen = resend()
    config.owner_email = "owner@example.com\nBcc: c@example.com"
    assert mail.send_request(request(), "pau@example.com") is False
    assert seen == []


@pytest.mark.parametrize("handler, logged", [
    (lambda r: httpx.Response(401, text=KEY), "status 401"),
    (lambda r: httpx.Response(409), "status 409"),
    (lambda r: httpx.Response(429), "status 429"),
    (lambda r: httpx.Response(500), "status 500"),
    (fail(httpx.ConnectError), "ConnectError"),
    (fail(httpx.ReadTimeout), "ReadTimeout"),
    (fail(ValueError), "ValueError"),
])
def test_a_failure_gives_false_and_logs_only_its_kind(resend, handler, logged, caplog):
    caplog.set_level(logging.DEBUG)
    resend(handler)
    assert mail.send_request(request(), "pau@example.com") is False
    assert logged in caplog.text
    assert all(r.exc_info is None for r in caplog.records)
    assert KEY not in caplog.text and "@" not in caplog.text


@pytest.mark.parametrize("changes", [{"proof": None}, {"asked_at": None}])
def test_broken_data_never_raises(resend, changes):
    seen = resend()
    assert mail.send_request(request(**changes), "pau@example.com") is False
    assert seen == []


def test_a_good_send_does_not_log_the_key(resend, caplog):
    caplog.set_level(logging.DEBUG)
    resend()
    assert mail.send_request(request(), "pau@example.com") is True
    assert KEY not in caplog.text and "@" not in caplog.text

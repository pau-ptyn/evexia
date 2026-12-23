from datetime import datetime
from urllib.parse import parse_qs, urlparse

import pytest

from app import clock
from app.models import TelegramLink
from tests.jobs.conftest import SECRET


@pytest.fixture
def say(client, bot):
    """say("/stop") posts an update like Telegram does and returns the reply text."""

    def post(text, chat=100, kind="private", secret=SECRET):
        r = client.post("/api/telegram/webhook", headers={"X-Telegram-Bot-Api-Secret-Token": secret},
                        json={"update_id": 1, "message": {"chat": {"id": chat, "type": kind}, "text": text}})
        assert r.status_code == 200, r.text
        body = r.json()
        if body:
            assert (body["method"], body["chat_id"]) == ("sendMessage", chat)
        return body.get("text", "")

    return post


def new_code(client):
    body = client.post("/api/telegram/link").json()
    url = urlparse(body["url"])
    assert (url.netloc, url.path) == ("t.me", "/evexia_bot")
    return parse_qs(url.query)["start"][0], datetime.fromisoformat(body["expires_at"])


def status(client):
    return client.get("/api/telegram").json()


def test_not_available_without_a_bot_token(sign_in, make_user):
    c = sign_in(make_user())
    assert status(c) == {"linked": False, "available": False}
    r = c.post("/api/telegram/link")
    assert (r.status_code, r.json()["error"]["code"]) == (503, "telegram_off")


def test_link_works_once(sign_in, make_user, say, db):
    user = make_user()
    c = sign_in(user)
    code, _ = new_code(c)
    assert db.get(TelegramLink, user.id).code_hash != code
    assert status(c) == {"linked": False, "available": True}
    assert "linked" in say(f"/start {code}")
    assert status(c)["linked"]
    assert "no longer works" in say(f"/start {code}", chat=200)
    assert db.get(TelegramLink, user.id).chat_id == "100"


def test_a_repeated_start_does_not_sound_like_a_failure(sign_in, make_user, say):
    """A double tap, or Telegram sending the same message again after a slow answer."""
    c = sign_in(make_user())
    code, _ = new_code(c)
    say(f"/start {code}")
    assert "already linked" in say(f"/start {code}")
    assert status(c)["linked"]


def test_the_welcome_promises_nothing_that_health_answers_can_hide(sign_in, make_user, say):
    code, _ = new_code(sign_in(make_user()))
    answer = say(f"/start {code}").lower()
    assert "linked" in answer and "/stop" in answer and "settings" in answer
    assert not any(word in answer for word in ("food", "weight", "calorie", "kcal", "report", "exercise"))


def test_code_ends_after_15_minutes(sign_in, make_user, say, at):
    at(2026, 12, 23, 10, 0)
    c = sign_in(make_user())
    code, expires = new_code(c)
    assert (expires - clock.now()).total_seconds() == 15 * 60
    at(2026, 12, 23, 10, 15)
    assert "no longer works" in say(f"/start {code}")
    assert not status(c)["linked"]


def test_a_new_code_replaces_the_old_one(sign_in, make_user, say):
    c = sign_in(make_user())
    old, _ = new_code(c)
    new, _ = new_code(c)
    assert "no longer works" in say(f"/start {old}")
    assert "linked" in say(f"/start {new}")


def test_one_chat_belongs_to_one_user(sign_in, make_user, say, link, db):
    first, second = link(make_user()), make_user()
    c = sign_in(second)
    code, _ = new_code(c)
    assert "another account" in say(f"/start {code}")
    assert db.get(TelegramLink, first.id).chat_id == "100"
    assert not status(c)["linked"]
    say("/stop")
    assert "linked" in say(f"/start {code}")
    assert status(c)["linked"]


def test_stop_unlinks_only_this_chat(make_user, say, link, db):
    first, second = link(make_user()), link(make_user(), "200")
    assert say("/stop")
    assert db.get(TelegramLink, first.id) is None
    assert db.get(TelegramLink, second.id) is not None


def test_unlink_in_the_app(sign_in, make_user, link, bot, db):
    first, second = link(make_user()), link(make_user(), "200")
    c = sign_in(first)
    assert c.delete("/api/telegram").status_code == 204
    assert not status(c)["linked"]
    assert db.get(TelegramLink, second.id) is not None


def test_demo_cannot_link(sign_in, make_user, bot):
    c = sign_in(make_user(is_demo=True))
    assert c.post("/api/telegram/link").status_code == 403
    assert c.delete("/api/telegram").status_code == 403


def test_group_chats_are_ignored(sign_in, make_user, say):
    c = sign_in(make_user())
    code, _ = new_code(c)
    assert say(f"/start {code}", kind="group") == ""
    assert not status(c)["linked"]


@pytest.mark.parametrize("headers", [{}, {"X-Telegram-Bot-Api-Secret-Token": "wrong"},
                                     {"X-Telegram-Bot-Api-Secret-Token": "é".encode()}])
def test_webhook_needs_the_secret(client, bot, headers):
    assert client.post("/api/telegram/webhook", headers=headers, json={}).status_code == 403


def test_webhook_is_closed_when_no_secret_is_set(client):
    from app.config import settings
    assert not settings().telegram_webhook_secret
    r = client.post("/api/telegram/webhook", headers={"X-Telegram-Bot-Api-Secret-Token": ""}, json={})
    assert r.status_code == 403


@pytest.mark.parametrize("body", [b"", b"not json", b"[]", b"{}", b'{"message": null}', b'{"message": {"text": 5}}',
                                  b'{"message": {"chat": {"id": 1, "type": "private"}, "text": "hello"}}',
                                  b'{"message": {"chat": {"id": 1, "type": "private"}, "text": "  "}}',
                                  b'{"message": {"chat": {"id": 1, "type": "private"}, "photo": []}}',
                                  b'{"message": {"chat": {"type": "private"}, "text": "/stop"}}',
                                  b'{"edited_message": {"text": "/stop"}}'])
def test_webhook_accepts_what_it_does_not_understand(client, bot, body):
    r = client.post("/api/telegram/webhook", headers={"X-Telegram-Bot-Api-Secret-Token": SECRET}, content=body)
    assert (r.status_code, r.json()) == (200, {})


def test_webhook_survives_broken_text(client, bot):
    body = b'{"message": {"chat": {"id": 1, "type": "private"}, "text": "/start \\ud800"}}'
    r = client.post("/api/telegram/webhook", headers={"X-Telegram-Bot-Api-Secret-Token": SECRET}, content=body)
    assert r.status_code == 200

"""Wrong tries are counted by address and email together, by address, and by email."""

from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app import clock
from app.auth import service
from app.config import settings
from app.models import LoginAttempt, User, UserSession
from tests.auth.conftest import PASSWORD

EMAIL = "ana@example.com"


@pytest.fixture
def at(app):
    """at("203.0.113.1") is a new device at that address."""

    def new(address: str, **headers) -> TestClient:
        return TestClient(app, base_url="https://testserver", client=(address, 50000),
                          headers={"Origin": settings().web_origin} | headers)

    return new


def login(client, email=EMAIL, password="wrong password") -> int:
    return client.post("/api/auth/login", json=dict(email=email, password=password)).status_code


def recover(client, code="WRONG", email=EMAIL) -> int:
    return client.post("/api/auth/recover", json=dict(
        email=email, recovery_code=code, new_password="a new password")).status_code


def test_wrong_tries_from_elsewhere_do_not_lock_the_owner_out(signup, at):
    _, code = signup()
    stranger, owner = at("203.0.113.1"), at("203.0.113.2")
    assert [login(stranger) for _ in range(6)] == [401] * 5 + [429]
    assert [recover(stranger) for _ in range(6)] == [401] * 5 + [429]
    assert login(owner, password=PASSWORD) == 200
    assert login(stranger, password=PASSWORD) == 429  # the owner's login does not help the stranger
    assert recover(owner, code) == 200


def test_a_locked_login_does_not_stop_the_signed_in_owner(signup, at, monkeypatch):
    client, _ = signup()
    monkeypatch.setattr(service, "MAX_EMAIL_FAILURES", 5)
    for _ in range(5):
        login(at("203.0.113.1"))
    assert login(at("203.0.113.2"), password=PASSWORD) == 429

    body = dict(password=PASSWORD, new_password="a new password")
    assert client.post("/api/auth/password", json=body).status_code == 200
    for _ in range(5):
        login(at("203.0.113.1"))
    assert client.request("DELETE", "/api/auth/me", json={"password": "a new password"}).status_code == 204


def test_wrong_passwords_while_signed_in_do_not_lock_login(signup, at):
    client, _ = signup()
    for _ in range(5):
        client.request("DELETE", "/api/auth/me", json={"password": "wrong password"})
    assert client.request("DELETE", "/api/auth/me", json={"password": PASSWORD}).status_code == 429
    assert login(at("203.0.113.1"), password=PASSWORD) == 200


def test_guesses_spread_over_addresses_reach_a_ceiling(signup, at, monkeypatch):
    signup()
    monkeypatch.setattr(service, "MAX_EMAIL_FAILURES", 6)
    for n in range(6):
        assert login(at(f"203.0.113.{n}")) == 401
        assert login(at("198.51.100.1"), password=PASSWORD) == (200 if n < 5 else 429)  # a login does not reset it


def test_one_address_cannot_try_many_emails(signup, at, monkeypatch):
    signup()
    monkeypatch.setattr(service, "MAX_ADDRESS_FAILURES", 6)
    for n in range(6):
        assert (login if n % 2 else recover)(at("203.0.113.1"), email=f"p{n}@example.com") == 401
    assert login(at("203.0.113.1"), password=PASSWORD) == 429
    assert login(at("203.0.113.2"), password=PASSWORD) == 200


def test_one_ipv6_home_is_one_address(signup, at):
    signup()
    for n in range(5):
        login(at(f"2001:db8:1:2::{n}"))
    assert login(at("2001:db8:1:2:ffff::1")) == 429
    assert login(at("2001:db8:1:3::1")) == 401


def test_only_the_header_set_by_the_host_is_believed(signup, at, monkeypatch):
    signup()
    for n in range(5):
        login(at("10.0.0.1", **{"CF-Connecting-IP": f"203.0.113.{n}"}))
    assert login(at("10.0.0.1")) == 429  # not live: nobody replaces this header, so it is ignored

    monkeypatch.setattr(settings(), "app_env", "live")
    for n in range(5):
        fake = {"X-Forwarded-For": f"192.0.2.{n}", "X-Real-IP": f"192.0.2.{n}", "True-Client-IP": f"192.0.2.{n}"}
        assert login(at("10.0.0.1", **{"CF-Connecting-IP": "203.0.113.9"} | fake)) == 401
    assert login(at("10.0.0.2", **{"CF-Connecting-IP": "203.0.113.9"})) == 429
    assert login(at("10.0.0.1", **{"CF-Connecting-IP": "203.0.113.10"}), password=PASSWORD) == 200


PROXY_SECRET = "a-long-secret-shared-with-vercel"


def through_vercel(visitor: str, secret: str | None = PROXY_SECRET) -> dict[str, str]:
    """What Render gets for a website visitor: Vercel's own address, then the visitor's with Vercel's after it."""
    headers = {"CF-Connecting-IP": "198.51.100.7", "X-Forwarded-For": f"{visitor}, 198.51.100.7"}
    return headers if secret is None else headers | {"X-Evexia-Proxy": secret}


@pytest.fixture
def live(monkeypatch):
    monkeypatch.setattr(settings(), "app_env", "live")
    monkeypatch.setattr(settings(), "proxy_secret", PROXY_SECRET)


def test_website_visitors_have_their_own_limits(signup, at, live):
    signup()
    stranger, owner = through_vercel("203.0.113.1"), through_vercel("203.0.113.2")
    assert [login(at("10.0.0.1", **stranger)) for _ in range(6)] == [401] * 5 + [429]
    assert login(at("10.0.0.1", **owner), password=PASSWORD) == 200


@pytest.mark.parametrize("secret", [None, "", "wrong", PROXY_SECRET + "x", PROXY_SECRET[:-1], "caf\u00e9".encode()])
def test_without_the_right_secret_a_forwarded_address_is_not_believed(signup, at, live, secret):
    signup()
    for n in range(5):
        assert login(at("10.0.0.1", **through_vercel(f"203.0.113.{n}", secret))) == 401
    assert login(at("10.0.0.1", **through_vercel("203.0.113.9", secret))) == 429
    app = {"CF-Connecting-IP": "203.0.113.50"}  # the Android app calls Render itself
    assert login(at("10.0.0.1", **app), password=PASSWORD) == 200


@pytest.mark.parametrize("secret", [None, "", "anything"])
def test_a_server_without_a_secret_believes_nobody(signup, at, live, monkeypatch, secret):
    monkeypatch.setattr(settings(), "proxy_secret", "")
    signup()
    for n in range(5):
        login(at("10.0.0.1", **through_vercel(f"203.0.113.{n}", secret)))
    assert login(at("10.0.0.1", **through_vercel("203.0.113.9", secret))) == 429


@pytest.mark.parametrize("broken", ["", "unknown", "203.0.113.1:443", "<script>"])
def test_a_broken_forwarded_address_falls_back(signup, at, live, broken):
    signup()
    for _ in range(5):
        login(at("10.0.0.1", **through_vercel(broken)))
    assert login(at("10.0.0.2", **{"CF-Connecting-IP": "198.51.100.7"})) == 429


def test_the_secret_alone_falls_back(signup, at, live):
    signup()
    only = {"CF-Connecting-IP": "198.51.100.7", "X-Evexia-Proxy": PROXY_SECRET}
    for _ in range(5):
        login(at("10.0.0.1", **only))
    assert login(at("10.0.0.1", **only)) == 429
    assert login(at("10.0.0.1", **only | {"CF-Connecting-IP": "198.51.100.8"})) == 401


def test_outside_live_the_secret_is_ignored(signup, at, live, monkeypatch):
    monkeypatch.setattr(settings(), "app_env", "test")
    signup()
    for n in range(5):
        login(at("10.0.0.1", **through_vercel(f"203.0.113.{n}")))
    assert login(at("10.0.0.1")) == 429


def test_the_secret_and_the_address_are_not_logged(signup, at, live, caplog, capfd):
    signup()
    with caplog.at_level("DEBUG"):
        login(at("10.0.0.1", **through_vercel("203.0.113.1")))
        login(at("10.0.0.1", **through_vercel("203.0.113.1", "wrong-secret")))
    out = capfd.readouterr()
    text = caplog.text + out.out + out.err
    assert not any(hidden in text for hidden in (PROXY_SECRET, "wrong-secret", "203.0.113.1"))


def test_sample_logins_are_limited_per_address(db, at, monkeypatch):
    service.create_demo_user(db)
    monkeypatch.setattr(service, "MAX_DEMO_LOGINS", 3)

    def demo(address):
        return at(address).post("/api/auth/demo").status_code

    assert [demo("203.0.113.1") for _ in range(4)] == [200] * 3 + [429]
    assert demo("203.0.113.2") == 200
    later = clock.now() + timedelta(minutes=15, seconds=1)
    monkeypatch.setattr(clock, "now", lambda: later)
    assert demo("203.0.113.1") == 200


def test_only_the_newest_sample_sessions_are_kept(db, signup, at, monkeypatch):
    real, _ = signup()
    service.create_demo_user(db)
    monkeypatch.setattr(service, "MAX_DEMO_SESSIONS", 3)
    visitors = [at(f"203.0.113.{n}") for n in range(5)]
    for v in visitors:
        assert v.post("/api/auth/demo").status_code == 200
    assert [v.get("/api/auth/me").status_code for v in visitors] == [401, 401, 200, 200, 200]
    demo = select(User.id).where(User.is_demo)
    assert db.scalar(select(func.count()).select_from(UserSession).where(UserSession.user_id.in_(demo))) == 3
    assert real.get("/api/auth/me").status_code == 200


def test_addresses_are_not_stored_in_a_readable_or_guessable_way(db, signup, at):
    signup()
    login(at("203.0.113.1"))
    stored = set(db.scalars(select(LoginAttempt.key_hash)))
    assert len(stored) == 3
    guesses = {service._hash(f"{kind}:{who}") for kind in ("address", "login", "demo")
               for who in ("203.0.113.1", f"{EMAIL}:203.0.113.1")}
    assert not stored & guesses and not any("203.0" in s for s in stored)

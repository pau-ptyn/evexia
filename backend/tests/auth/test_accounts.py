from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import func, select, update

from app import clock
from app.auth import service
from app.config import settings
from app.models import Invite, User, UserSession
from tests.auth.conftest import PASSWORD, TERMS


def code(r) -> tuple[int, str]:
    return r.status_code, r.json()["error"]["code"]


def login(client, email="ana@example.com", password=PASSWORD):
    return client.post("/api/auth/login", json=dict(email=email, password=password))


def test_signup_signs_in(signup):
    client, _ = signup("Ana@Example.com")
    user = client.get("/api/auth/me").json()["user"]
    assert user.pop("id")
    assert user == dict(email="ana@example.com", is_demo=False, has_profile=False, ai_consent=False, terms_ok=True,
                        steps_deleted_at=None, is_owner=False)


def test_signup_needs_an_unused_invite(db, browser, signup):
    body = dict(email="ben@example.com", password=PASSWORD, is_adult=True, terms=TERMS)
    assert code(browser().post("/api/auth/signup", json=body | {"invite_code": "nope"})) == (403, "bad_invite")

    invite = service.create_invite(db)
    assert browser().post("/api/auth/signup", json=body | {"invite_code": invite.lower()}).status_code == 201
    again = body | {"invite_code": invite, "email": "cara@example.com"}
    assert code(browser().post("/api/auth/signup", json=again)) == (403, "bad_invite")


@pytest.mark.parametrize("change, field", [
    ({"password": "123456789"}, "password"),
    ({"is_adult": False}, "is_adult"),
    ({"is_adult": None}, "is_adult"),
    ({"email": "not an email"}, "email"),
])
def test_signup_checks_fields(db, browser, change, field):
    body = dict(email="ana@example.com", password="1234567890", is_adult=True, terms=TERMS,
                invite_code=service.create_invite(db))
    r = browser().post("/api/auth/signup", json=body | change)
    assert code(r) == (422, "invalid")
    assert r.json()["error"]["fields"] == [field]


def test_taken_email_keeps_the_invite(db, browser, signup):
    signup()
    invite = service.create_invite(db)
    body = dict(email="ANA@example.com", password=PASSWORD, invite_code=invite, is_adult=True, terms=TERMS)
    assert code(browser().post("/api/auth/signup", json=body)) == (409, "email_taken")
    assert db.scalar(select(func.count()).select_from(Invite).where(Invite.used_at.is_(None))) == 1


def test_cookie_is_protected(signup, browser, monkeypatch):
    signup()
    cookie = login(browser()).headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie and "secure" in cookie
    monkeypatch.setattr(settings(), "app_env", "local")
    assert "secure" not in login(browser()).headers["set-cookie"].lower()


def test_only_hashes_are_stored(db, signup):
    client, recovery = signup()
    user = db.scalar(select(User))
    token = client.cookies["evexia_session"]
    assert db.scalar(select(UserSession.token_hash)) not in (token, None)
    assert user.password_hash.startswith("$argon2id$")
    assert recovery not in user.recovery_hash


def test_session_ends_after_its_time(signup, monkeypatch):
    client, _ = signup()
    later = clock.now() + timedelta(days=service.SESSION_DAYS, minutes=1)
    monkeypatch.setattr(clock, "now", lambda: later)
    assert code(client.get("/api/auth/me")) == (401, "not_signed_in")


def test_logout_ends_the_session(db, signup):
    client, _ = signup()
    token = client.cookies["evexia_session"]
    assert client.post("/api/auth/logout").status_code == 204
    assert "evexia_session" not in client.cookies
    assert service.user_for_token(db, token) is None
    assert client.post("/api/auth/logout").status_code == 204


def test_unknown_email_and_wrong_password_look_the_same(signup, browser):
    signup()
    wrong, unknown = login(browser(), password="wrong password"), login(browser(), "nobody@example.com")
    assert code(wrong) == (401, "login_failed")
    assert (unknown.status_code, unknown.json()) == (wrong.status_code, wrong.json())


@pytest.mark.parametrize("email", ["ana@example.com", "nobody@example.com"])
def test_five_failed_logins_lock_for_15_minutes(signup, browser, monkeypatch, email):
    signup()
    signup("ben@example.com")
    for _ in range(5):
        assert login(browser(), email, "wrong password").status_code == 401
    assert code(login(browser(), email)) == (429, "too_many_attempts")
    assert login(browser(), "ben@example.com").status_code == 200

    later = clock.now() + timedelta(minutes=15, seconds=1)
    monkeypatch.setattr(clock, "now", lambda: later)
    assert login(browser(), email).status_code == (200 if email.startswith("ana") else 401)


def test_a_good_login_clears_failed_ones(signup, browser):
    signup()
    for _ in range(2):
        for _ in range(4):
            login(browser(), password="wrong password")
        assert login(browser()).status_code == 200


def recover(client, recovery, email="ana@example.com", password="a new password"):
    return client.post("/api/auth/recover", json=dict(email=email, recovery_code=recovery, new_password=password))


def test_recovery_code_works_once_and_ends_other_sessions(signup, browser):
    old, recovery = signup()
    other, _ = signup("ben@example.com")
    new = browser()
    r = recover(new, recovery.lower().replace("-", " "))
    assert r.status_code == 200
    assert r.json()["recovery_code"] != recovery
    assert new.get("/api/auth/me").status_code == 200
    assert old.get("/api/auth/me").status_code == 401
    assert other.get("/api/auth/me").status_code == 200
    assert login(browser()).status_code == 401
    assert login(browser(), password="a new password").status_code == 200

    assert code(recover(browser(), recovery)) == (401, "recovery_failed")
    assert recover(browser(), r.json()["recovery_code"]).status_code == 200


def test_recovery_hides_unknown_emails_and_is_limited(signup, browser):
    _, recovery = signup()
    unknown = recover(browser(), "WRONG", "nobody@example.com")
    for _ in range(5):
        wrong = recover(browser(), "WRONG")
        assert (wrong.status_code, wrong.json()) == (unknown.status_code, unknown.json())
    assert code(recover(browser(), recovery)) == (429, "too_many_attempts")


def test_recovery_works_while_login_is_locked(signup, browser):
    _, recovery = signup()
    for _ in range(5):
        login(browser(), password="wrong password")
    assert recover(browser(), recovery).status_code == 200
    assert login(browser(), password="a new password").status_code == 200


def reset(client, token):
    return client.post("/api/auth/reset", json=dict(token=token, new_password="a new password"))


def test_reset_link_works_once_and_ends_sessions(db, signup, browser):
    old, recovery = signup()
    replaced = service.create_reset_link(db, "ana@example.com")
    token = service.create_reset_link(db, "Ana@example.com")
    assert code(reset(browser(), replaced)) == (401, "bad_reset_link")
    r = reset(browser(), token)
    assert r.status_code == 200 and r.json()["recovery_code"] != recovery
    assert old.get("/api/auth/me").status_code == 401
    assert login(browser(), password="a new password").status_code == 200
    assert code(reset(browser(), token)) == (401, "bad_reset_link")


def test_reset_link_expires(db, signup, browser, monkeypatch):
    signup()
    token = service.create_reset_link(db, "ana@example.com")
    later = clock.now() + timedelta(minutes=service.RESET_MINUTES, seconds=1)
    monkeypatch.setattr(clock, "now", lambda: later)
    assert code(reset(browser(), token)) == (401, "bad_reset_link")


def test_ai_consent_can_be_given_and_taken_back(signup):
    client, _ = signup()
    for agree in (True, False):
        assert client.post("/api/auth/ai-consent", json={"agree": agree}).json()["user"]["ai_consent"] is agree
        assert client.get("/api/auth/me").json()["user"]["ai_consent"] is agree


def test_old_accounts_agree_to_new_terms_once(sign_in, make_user, db, monkeypatch):
    user = make_user(terms="2026-12-23")
    client = sign_in(user)
    assert client.get("/api/auth/me").json()["user"]["terms_ok"] is False
    for old in ("2026-12-23", None):
        assert code(client.post("/api/auth/terms", json={"terms": old})) == (422, "invalid")
    first = datetime(2026, 12, 24, 3, tzinfo=UTC)
    for now in (first, first + timedelta(days=1)):
        monkeypatch.setattr(clock, "now", lambda now=now: now)
        assert client.post("/api/auth/terms", json={"terms": TERMS}).json()["user"]["terms_ok"] is True
    db.refresh(user)
    assert (user.terms_version, user.terms_accepted_at) == (TERMS, first)


def test_the_sample_account_cannot_agree(sign_in, make_user):
    client = sign_in(make_user(is_demo=True, terms=None))
    assert code(client.post("/api/auth/terms", json={"terms": TERMS})) == (403, "demo_read_only")


def test_has_profile(sign_in, make_user):
    assert sign_in(make_user(goal="lose")).get("/api/auth/me").json()["user"]["has_profile"] is True


def test_demo_needs_no_password_and_is_read_only(db, browser):
    demo = browser()
    assert code(demo.post("/api/auth/demo")) == (503, "demo_unavailable")
    service.create_demo_user(db)
    assert demo.post("/api/auth/demo").json()["user"]["is_demo"] is True
    assert demo.get("/api/auth/me").status_code == 200
    assert code(demo.post("/api/auth/ai-consent", json={"agree": True})) == (403, "demo_read_only")
    assert code(demo.request("DELETE", "/api/auth/me", json={"password": "x"})) == (403, "demo_read_only")
    assert service.create_reset_link(db, service.DEMO_EMAIL) is None
    assert demo.post("/api/auth/logout").status_code == 204


@pytest.mark.parametrize("terms", [None, True, "", "2020-01-01", "2026-12-23"])
def test_signup_needs_the_current_terms(db, browser, terms):
    body = dict(email="ana@example.com", password=PASSWORD, is_adult=True, invite_code=service.create_invite(db))
    for wrong in (body, body | {"terms": terms}):
        r = browser().post("/api/auth/signup", json=wrong)
        assert code(r) == (422, "invalid") and r.json()["error"]["fields"] == ["terms"]


def test_the_accepted_terms_are_saved_and_exported(signup):
    client, _ = signup()
    account = client.get("/api/auth/export").json()["account"]
    assert account["terms_version"] == TERMS and account["terms_accepted_at"]


def test_refused_terms_make_no_account_and_keep_the_invite(db, browser):
    invite = service.create_invite(db)
    body = dict(email="ana@example.com", password=PASSWORD, is_adult=True, invite_code=invite)
    assert code(browser().post("/api/auth/signup", json=body | {"terms": "2020-01-01"})) == (422, "invalid")
    assert db.scalar(select(func.count()).select_from(User)) == 0
    assert browser().post("/api/auth/signup", json=body | {"terms": TERMS}).status_code == 201


def test_the_time_of_accepting_is_saved_and_does_not_move(db, signup, browser, monkeypatch):
    accepted = datetime(2026, 12, 24, 3, 4, 5, tzinfo=UTC)
    monkeypatch.setattr(clock, "now", lambda: accepted)
    signup()
    user = db.scalar(select(User))
    db.refresh(user)
    assert (user.terms_version, user.terms_accepted_at) == (TERMS, accepted)

    monkeypatch.setattr(clock, "now", lambda: accepted + timedelta(days=3))
    client = browser()
    assert login(client).status_code == 200
    account = client.get("/api/auth/export").json()["account"]
    assert account["terms_version"] == TERMS
    assert datetime.fromisoformat(account["terms_accepted_at"]) == accepted


def test_an_account_from_before_the_terms_still_works(db, signup, browser):
    signup()
    db.execute(update(User).values(terms_version=None, terms_accepted_at=None))
    db.commit()
    db.expire_all()
    client = browser()
    assert login(client).status_code == 200
    assert client.get("/api/auth/me").status_code == 200
    r = client.get("/api/auth/export")
    assert r.status_code == 200
    account = r.json()["account"]
    assert account["email"] == "ana@example.com"
    assert (account["terms_version"], account["terms_accepted_at"]) == (None, None)

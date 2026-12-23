import pytest
from sqlalchemy import func, select

from app import db as appdb
from app.auth import cli
from app.config import settings
from app.models import User
from tests.auth.conftest import PASSWORD, TERMS


@pytest.fixture(autouse=True)
def test_database(db, monkeypatch):
    monkeypatch.setattr(appdb, "session", lambda: db)


def test_invite_can_be_used(browser, capsys):
    cli.main(["invite"])
    body = dict(email="ana@example.com", password=PASSWORD, invite_code=capsys.readouterr().out.strip(),
                is_adult=True, terms=TERMS)
    assert browser().post("/api/auth/signup", json=body).status_code == 201


def test_reset_link(signup, browser, capsys):
    signup()
    cli.main(["reset-link", "ana@example.com"])
    page, token = capsys.readouterr().out.strip().split("#token=")
    assert page == f"{settings().web_origin}/reset"
    r = browser().post("/api/auth/reset", json=dict(token=token, new_password="a new password"))
    assert r.status_code == 200


def test_reset_link_for_unknown_email(capsys):
    with pytest.raises(SystemExit) as e:
        cli.main(["reset-link", "nobody@example.com"])
    assert e.value.code == "No account has that email."


def test_demo_is_created_once(db, capsys):
    cli.main(["demo"])
    cli.main(["demo"])
    assert db.scalar(select(func.count()).select_from(User).where(User.is_demo)) == 1

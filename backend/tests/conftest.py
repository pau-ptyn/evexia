import os
import uuid
from datetime import date

os.environ.update(APP_ENV="test", WEB_ORIGIN="http://localhost:5173", READER="fake", GEMINI_API_KEY="", TELEGRAM_BOT_TOKEN="")

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app import db as appdb
from app.auth.service import TERMS
from app.deps import current_user, get_db
from app.main import create_app
from app.models import Base, Profile, User


@pytest.fixture(scope="session")
def engine():
    """A new empty database for each test run, so runs can happen side by side."""
    outside = os.environ.get("TEST_DATABASE_URL")
    if outside:
        e = appdb.make_engine(appdb.normalise(outside))
        name = None
    else:
        name = f"test_{uuid.uuid4().hex[:12]}"
        admin = appdb.make_engine(appdb.local_url()).execution_options(isolation_level="AUTOCOMMIT")
        with admin.connect() as c:
            c.execute(text(f"CREATE DATABASE {name}"))
        e = appdb.make_engine(appdb.local_url(name))
    with e.begin() as c:
        c.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        Base.metadata.create_all(c)
    yield e
    e.dispose()
    if name:
        with admin.connect() as c:
            c.execute(text(f"DROP DATABASE {name} WITH (FORCE)"))
        admin.dispose()


@pytest.fixture
def db(engine):
    """Everything a test writes is undone, even after commit()."""
    with engine.connect() as c:
        outer = c.begin()
        s = Session(c, join_transaction_mode="create_savepoint", expire_on_commit=False)
        yield s
        s.close()
        outer.rollback()


@pytest.fixture
def app(db):
    a = create_app()
    a.dependency_overrides[get_db] = lambda: db
    return a


@pytest.fixture
def client(app):
    """Not signed in. Sends the Origin header like our own web page does."""
    return TestClient(app, headers={"Origin": "http://localhost:5173"})


@pytest.fixture
def sign_in(app, client):
    """sign_in(user) makes `client` act as that user without the login screen."""

    def use(user: User) -> TestClient:
        app.dependency_overrides[current_user] = lambda: user
        return client

    return use


@pytest.fixture
def make_user(db):
    """make_user() has no profile. make_user(goal="lose") adds one with safe defaults."""

    def make(*, is_demo=False, terms=TERMS, **profile) -> User:
        u = User(email=f"{uuid.uuid4().hex}@example.test", password_hash="x", is_demo=is_demo,
                 terms_version=terms)
        if profile:
            base = dict(goal="gain", start_kg=58, goal_kg=64, height_cm=170, birth_date=date(1998, 1, 1),
                        sex="male", activity="light", place="home", days_per_week=4, level="beginner")
            u.profile = Profile(**(base | profile))
        db.add(u)
        db.commit()
        return u

    return make

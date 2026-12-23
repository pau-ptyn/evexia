from datetime import UTC, date, datetime

from app import clock


def test_alive(client):
    assert client.get("/api/health").json() == {"ok": True}


def test_day_changes_at_midnight_in_manila(monkeypatch):
    monkeypatch.setattr(clock, "now", lambda: datetime(2026, 12, 22, 16, 5, tzinfo=UTC))
    assert clock.today() == date(2026, 12, 23)


def test_monday():
    assert clock.monday(date(2026, 12, 27)) == date(2026, 12, 21)


def test_profile_saved(make_user):
    assert make_user(goal="lose").profile.goal == "lose"


def test_models_match_migrations(engine):
    from alembic.autogenerate import compare_metadata
    from alembic.command import upgrade
    from alembic.config import Config
    from alembic.migration import MigrationContext
    from sqlalchemy import text

    from app.models import Base

    with engine.connect() as c:
        outer = c.begin()
        c.execute(text("CREATE SCHEMA fresh"))
        c.execute(text("SET LOCAL search_path TO fresh, public"))
        cfg = Config("alembic.ini")
        cfg.attributes["connection"] = c
        upgrade(cfg, "head")
        c.execute(text("SET LOCAL search_path TO fresh"))
        diff = compare_metadata(MigrationContext.configure(c), Base.metadata)
        outer.rollback()
    assert diff == []

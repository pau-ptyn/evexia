"""The migration goes up and down with a person already there, and is undone."""

from alembic.command import downgrade, upgrade
from alembic.config import Config
from sqlalchemy import inspect, text

BEFORE = "89157833eebd"
AFTER = "f3a92d7c5b10"
TABLES = {"step_days", "exercise_checks"}


def test_up_down_up(engine):
    with engine.connect() as c:
        outer = c.begin()
        c.execute(text("CREATE SCHEMA old_activity"))
        c.execute(text("SET LOCAL search_path TO old_activity, public"))
        cfg = Config("alembic.ini")
        cfg.attributes["connection"] = c

        def tables():
            return set(inspect(c).get_table_names(schema="old_activity"))

        upgrade(cfg, BEFORE)
        before = tables()
        assert not before & TABLES
        c.execute(text("INSERT INTO old_activity.users (id, email, password_hash, is_demo) "
                       "VALUES (gen_random_uuid(), 'ana@example.com', 'x', false)"))
        upgrade(cfg, AFTER)
        assert tables() == before | TABLES
        assert c.scalar(text("SELECT count(*) FROM old_activity.users WHERE steps_deleted_at IS NULL")) == 1
        c.execute(text("INSERT INTO old_activity.step_days (id, user_id, date, steps) "
                       "SELECT gen_random_uuid(), id, '2026-12-23', 5 FROM old_activity.users"))
        downgrade(cfg, BEFORE)
        assert tables() == before
        assert c.scalar(text("SELECT email FROM old_activity.users")) == "ana@example.com"
        upgrade(cfg, AFTER)
        assert tables() == before | TABLES
        outer.rollback()

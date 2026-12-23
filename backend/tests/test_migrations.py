"""Migrations with people already in the table. Runs in the test run's own database, and is undone."""

from alembic.command import downgrade, upgrade
from alembic.config import Config
from sqlalchemy import inspect, text

TERMS = {"terms_version", "terms_accepted_at"}


def test_accepted_terms_up_and_down_keep_an_existing_user(engine):
    with engine.connect() as c:
        outer = c.begin()
        c.execute(text("CREATE SCHEMA old"))
        c.execute(text("SET LOCAL search_path TO old, public"))
        cfg = Config("alembic.ini")
        cfg.attributes["connection"] = c

        def columns():
            return {col["name"] for col in inspect(c).get_columns("users", schema="old")}

        def user():
            return dict(c.execute(text("SELECT * FROM old.users")).mappings().one())

        upgrade(cfg, "e20a2163cbfe")
        before = columns()
        assert not before & TERMS
        c.execute(text("INSERT INTO old.users (id, email, password_hash, is_demo) "
                       "VALUES (gen_random_uuid(), 'ana@example.com', 'x', false)"))
        old = user()

        upgrade(cfg, "89157833eebd")
        assert columns() == before | TERMS
        assert user() == old | dict.fromkeys(TERMS)

        downgrade(cfg, "e20a2163cbfe")
        assert columns() == before and user() == old

        upgrade(cfg, "89157833eebd")
        assert user() == old | dict.fromkeys(TERMS)
        outer.rollback()

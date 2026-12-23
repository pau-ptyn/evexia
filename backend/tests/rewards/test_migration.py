"""The migration goes up and down with a person already there, and is undone."""

from alembic.command import downgrade, upgrade
from alembic.config import Config
from sqlalchemy import inspect, text

BEFORE, AFTER = "f3a92d7c5b10", "a4c81e5f2d63"


def test_up_down_up(engine):
    with engine.connect() as c:
        outer = c.begin()
        c.execute(text("CREATE SCHEMA old_rewards"))
        c.execute(text("SET LOCAL search_path TO old_rewards, public"))
        cfg = Config("alembic.ini")
        cfg.attributes["connection"] = c

        def tables():
            return set(inspect(c).get_table_names(schema="old_rewards"))

        upgrade(cfg, BEFORE)
        before = tables()
        c.execute(text("INSERT INTO old_rewards.users (id, email, password_hash, is_demo) "
                       "VALUES (gen_random_uuid(), 'ana@example.com', 'x', false)"))
        upgrade(cfg, AFTER)
        assert tables() == before | {"reward_requests"}
        c.execute(text("INSERT INTO old_rewards.reward_requests (id, user_id, client_id, pesos, points, status, proof) "
                       "SELECT gen_random_uuid(), id, gen_random_uuid(), 50, 500, 'asked', '{}' FROM old_rewards.users"))
        downgrade(cfg, BEFORE)
        assert tables() == before
        assert c.scalar(text("SELECT email FROM old_rewards.users")) == "ana@example.com"
        upgrade(cfg, AFTER)
        assert tables() == before | {"reward_requests"}
        outer.rollback()


def test_the_migration_makes_the_same_table_as_the_model(engine):
    with engine.connect() as c:
        outer = c.begin()
        c.execute(text("CREATE SCHEMA new_rewards"))
        c.execute(text("SET LOCAL search_path TO new_rewards, public"))
        cfg = Config("alembic.ini")
        cfg.attributes["connection"] = c
        upgrade(cfg, AFTER)

        def shape(schema):
            i = inspect(c)
            kw = dict(schema=schema)
            t = "reward_requests"
            return (
                [(x["name"], str(x["type"]), x["nullable"], x["default"]) for x in i.get_columns(t, **kw)],
                sorted((x["name"], x["sqltext"]) for x in i.get_check_constraints(t, **kw)),
                sorted((x["name"], x["unique"], tuple(x["column_names"]),
                        x.get("dialect_options", {}).get("postgresql_where")) for x in i.get_indexes(t, **kw)),
                sorted((x["name"], tuple(x["column_names"])) for x in i.get_unique_constraints(t, **kw)),
                [(x["name"], x["options"]) for x in i.get_foreign_keys(t, **kw)],
            )

        assert shape("new_rewards") == shape("public")
        outer.rollback()

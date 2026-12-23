"""Real connections and real commits, so the two limits are tested the way they run online."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import pytest
from sqlalchemy import delete, select, text
from sqlalchemy.orm import Session

from app.errors import ApiError
from app.meals import quota
from app.models import AiUsage, User

DAY = date(2001, 1, 1)


@pytest.fixture
def people(engine):
    with Session(engine) as s:
        users = [User(email=f"quota{n}@example.test", password_hash="x") for n in range(3)]
        s.add_all(users)
        s.commit()
        ids = [u.id for u in users]
    yield ids
    with Session(engine) as s:
        s.execute(delete(AiUsage).where(AiUsage.date == DAY))
        s.execute(delete(User).where(User.id.in_(ids)))
        s.commit()


@pytest.fixture
def limits(monkeypatch):
    def use(user, app):
        monkeypatch.setattr(quota.settings(), "scans_per_user", user)
        monkeypatch.setattr(quota.settings(), "scans_per_app", app)

    return use


def used(engine):
    with Session(engine) as s:
        return dict(s.execute(select(AiUsage.user_id, AiUsage.count).where(AiUsage.date == DAY)).all())


def rush(engine, users, action=quota.take):
    def one(user):
        with Session(engine) as s:
            try:
                action(s, user, DAY)
                return True
            except ApiError:
                return False

    with ThreadPoolExecutor(5) as pool:
        return sum(pool.map(one, users))


def test_user_limit_when_many_run_at_once(engine, people, limits):
    limits(4, 100)
    assert rush(engine, [people[0]] * 20) == 4
    assert used(engine) == {people[0]: 4, None: 4}


def test_app_limit_when_many_run_at_once(engine, people, limits):
    limits(100, 7)
    assert rush(engine, people * 7) == 7
    counts = used(engine)
    assert counts.pop(None) == 7 and sum(counts.values()) == 7


def test_second_connection_waits_for_the_first(engine, people, limits):
    limits(1, 100)
    with Session(engine) as first, Session(engine) as second:
        first.execute(quota.CHANGE, quota.values(people[0], DAY, 1))  # not committed yet
        second.execute(text("SET LOCAL lock_timeout = '200ms'"))
        with pytest.raises(Exception, match="lock timeout"):
            quota.take(second, people[0], DAY)
        second.rollback()
        first.commit()
        with pytest.raises(ApiError):
            quota.take(second, people[0], DAY)


def test_giving_back_while_others_take(engine, people, limits):
    limits(1000, 1000)
    rush(engine, people * 5)

    def both(s, user, day):
        quota.take(s, user, day)
        quota.give_back(s, user, day)

    assert rush(engine, people * 10, both) == 30
    assert used(engine) == {None: 15} | dict.fromkeys(people, 5)


def test_zero_turns_reading_off(engine, people, limits):
    limits(10, 0)
    assert rush(engine, [people[0]]) == 0
    assert used(engine) == {}


def test_give_back_never_goes_below_zero(engine, people):
    with Session(engine) as s:
        quota.give_back(s, people[0], DAY)
    assert set(used(engine).values()) == {0}

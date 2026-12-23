"""Real connections, because a phone can send the same thing twice at the same moment."""
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier

import pytest
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.activity import service
from app.errors import ApiError
from app.models import ExerciseCheck, StepDay, User
from tests.activity.conftest import TODAY


@pytest.fixture
def user(engine):
    with Session(engine, expire_on_commit=False) as s:
        u = User(email="activity-at-once@example.test", password_hash="x")
        s.add(u)
        s.commit()
    yield u
    with Session(engine) as s:
        s.execute(delete(User).where(User.id == u.id))
        s.commit()


def together(engine, work, n=4):
    ready = Barrier(n)

    def one(i):
        with Session(engine, expire_on_commit=False) as s:
            s.scalar(select(1))  # connected before the start
            ready.wait(10)
            return work(s, i)

    with ThreadPoolExecutor(n) as pool:
        return list(pool.map(one, range(n)))


def test_the_same_check_is_saved_once(engine, user):
    key = uuid.uuid4()
    ids = together(engine, lambda s, _: service.add_check(s, user, key, "squat", 5, 20)["id"])
    assert len(set(ids)) == 1
    with Session(engine) as s:
        assert s.scalar(select(func.count(ExerciseCheck.id)).where(ExerciseCheck.user_id == user.id)) == 1


def test_the_daily_limit_holds(engine, user, monkeypatch):
    monkeypatch.setattr(service, "CHECKS_PER_DAY", 2)

    def work(s, _):
        try:
            return bool(service.add_check(s, user, uuid.uuid4(), "squat", 5, 20))
        except ApiError as e:
            return e.code

    results = together(engine, work)
    assert results.count(True) == 2 and results.count("check_limit") == 2


def test_the_highest_steps_win_in_any_order(engine, user):
    days = [TODAY - timedelta(days=n) for n in range(8)]

    def work(s, i):
        for n in range(10):  # opposite orders would block each other without sorting
            service.save_steps(s, user, [(d, i * 100 + n) for d in (days if i % 2 else days[::-1])], None)

    together(engine, work)
    with Session(engine) as s:
        assert set(s.scalars(select(StepDay.steps).where(StepDay.user_id == user.id))) == {309}


def test_a_save_during_a_deletion_brings_nothing_back(engine, user):
    def work(s, i):
        if i == 0:
            return service.remove_steps(s, s.get_one(User, user.id))
        for n in range(20):
            try:
                service.save_steps(s, user, [(TODAY, n)], None)
            except ApiError as e:
                return e.code

    together(engine, work)
    with Session(engine) as s:
        assert s.scalar(select(func.count(StepDay.id)).where(StepDay.user_id == user.id)) == 0

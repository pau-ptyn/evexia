import uuid
from datetime import UTC, date, datetime, time

import pytest

from app import clock
from app.models import ExerciseCheck, StepDay

TODAY = date(2026, 12, 23)  # a Wednesday


@pytest.fixture(autouse=True)
def at(monkeypatch):
    """at(date) sets the time to noon in Manila. at(date, time) sets an exact Manila time."""

    def use(d: date, t: time = time(12)):
        moment = datetime.combine(d, t, clock.MANILA).astimezone(UTC)
        monkeypatch.setattr(clock, "now", lambda: moment)

    use(TODAY)
    return use


@pytest.fixture
def me(make_user):
    return make_user(goal="gain")


@pytest.fixture
def api(sign_in, me):
    return sign_in(me)


@pytest.fixture
def add_steps(db):
    """add_steps(user, date, steps) saves the steps of one day."""

    def add(user, on: date, steps: int) -> StepDay:
        row = StepDay(user_id=user.id, date=on, steps=steps)
        db.add(row)
        db.commit()
        return row

    return add


@pytest.fixture
def add_check(db):
    """add_check(user, date, "squat", 10, 30) saves one camera check. Reps are None for a plank."""

    def add(user, on: date, exercise: str, reps: int | None, seconds: int) -> ExerciseCheck:
        row = ExerciseCheck(user_id=user.id, client_id=uuid.uuid4(), date=on, exercise=exercise, reps=reps,
                            seconds=seconds, at=datetime.combine(on, time(12), clock.MANILA))
        db.add(row)
        db.commit()
        return row

    return add

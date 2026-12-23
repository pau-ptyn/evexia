from datetime import UTC, date, datetime, time

import pytest

from app import clock

TODAY = date(2026, 12, 23)  # a Wednesday
MONDAY = date(2026, 12, 21)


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

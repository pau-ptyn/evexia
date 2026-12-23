import sys
from datetime import UTC, date, datetime, time
from types import ModuleType, SimpleNamespace

import pytest

import app.health
from app import clock

MONDAY = date(2026, 12, 21)


@pytest.fixture(autouse=True)
def access(monkeypatch):
    """Stands in for app.health.service. Change the flags to test a restricted user."""
    flags = SimpleNamespace(calories=True, food_log=True, weight=True, plan=True, protein=True)
    fake = ModuleType("app.health.service")
    fake.access = lambda profile: flags
    monkeypatch.setitem(sys.modules, "app.health.service", fake)
    monkeypatch.setattr(app.health, "service", fake, raising=False)
    return flags


@pytest.fixture
def at(monkeypatch):
    """at(date) sets the time to noon in Manila. at(date, time) sets an exact Manila time."""

    def use(d: date, t: time = time(12)):
        moment = datetime.combine(d, t, clock.MANILA).astimezone(UTC)
        monkeypatch.setattr(clock, "now", lambda: moment)

    use(MONDAY)
    return use


@pytest.fixture
def seeded(db, at):
    from app.exercise.seed import load

    load(db)
    return db

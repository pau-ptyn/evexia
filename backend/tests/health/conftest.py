import sys
from datetime import UTC, date, datetime
from types import ModuleType

import pytest

from app import clock


@pytest.fixture
def set_day(monkeypatch):
    """set_day(date) makes it noon in Manila on that day."""

    def use(d: date) -> date:
        monkeypatch.setattr(clock, "now", lambda: datetime(d.year, d.month, d.day, 4, tzinfo=UTC))
        return d

    return use


@pytest.fixture(autouse=True)
def today(set_day) -> date:
    return set_day(date(2026, 12, 6))  # a Sunday


@pytest.fixture(autouse=True)
def weeks_made(monkeypatch) -> list:
    """Stands in for app.exercise.service, which belongs to another task."""
    calls = []
    fake = ModuleType("app.exercise.service")
    fake.ensure_week = lambda db, user, monday, start=None: calls.append((user.id, monday, start))
    fake.rebuild_week = lambda db, user, on: calls.append((user.id, "rebuild", on))
    monkeypatch.setitem(sys.modules, "app.exercise.service", fake)
    import app.exercise

    monkeypatch.setattr(app.exercise, "service", fake, raising=False)
    return calls


@pytest.fixture
def answers():
    """A woman of 30, 60 kg, 160 cm. Daily need: (600+1000-150-161) x 1.55 = 1997.95."""

    def make(**changes) -> dict:
        return dict(goal="lose", current_kg=60, goal_kg=55, height_cm=160, birth_date="1996-02-01", sex="female",
                    activity="light", place="home", days_per_week=3, level="beginner",
                    pregnant_or_breastfeeding=False, eating_disorder=False, kidney_disease=False,
                    other_condition=False, doctor_ok=False) | changes

    return make

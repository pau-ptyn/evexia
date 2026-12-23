import sys
from datetime import UTC, date, datetime
from types import SimpleNamespace as NS

import pytest

import app.exercise
import app.health
import app.meals
from app import clock
from app.config import settings
from app.models import TelegramLink

TOKEN = "12345:VERY-SECRET"
SECRET = "webhook-secret"


@pytest.fixture
def at(monkeypatch):
    """at(2026, 12, 23, 7) sets the clock, in Manila time."""

    def set_clock(*parts):
        moment = datetime(*parts, tzinfo=clock.MANILA).astimezone(UTC)
        monkeypatch.setattr(clock, "now", lambda: moment)

    return set_clock


@pytest.fixture
def bot(monkeypatch):
    s = settings()
    monkeypatch.setattr(s, "telegram_bot_token", TOKEN)
    monkeypatch.setattr(s, "telegram_bot_name", "evexia_bot")
    monkeypatch.setattr(s, "telegram_webhook_secret", SECRET)


@pytest.fixture
def make_user(make_user, db):
    """People here joined before the fixed dates used in these tests."""

    def make(**kw):
        u = make_user(**kw)
        u.created_at = datetime(2026, 12, 1, tzinfo=UTC)
        db.commit()
        return u

    return make


@pytest.fixture
def link(db):
    def make(user, chat="100"):
        db.add(TelegramLink(user_id=user.id, chat_id=chat, linked_at=clock.now()))
        db.commit()
        return user

    return make


class World:
    """Stands in for the health, meals and exercise services. `calls` keeps the order."""

    def __init__(self):
        self.calls = []
        self.restricted = {}  # user id -> access names that are off
        self.day = NS(kind="workout", title="Push and core", minutes=25, done_at=None)
        self.kcal = {}  # date -> (low, high)
        self.broken = set()  # user ids whose plan or food fails
        self.changed, self.reason = False, "Your weight is changing at a good pace, so your target stays the same."

    def access(self, profile):
        off = self.restricted.get(profile.user_id, ()) if profile else ("all",)
        return NS(**{k: k not in off and "all" not in off
                     for k in ("calories", "food_log", "weight", "plan", "protein")})

    def weekly_review(self, db, user, on):
        self._check(user)
        self.calls.append(("review", on))
        return NS(changed=self.changed, reason=self.reason, target=None, trend_kg=None)

    def ensure_week(self, db, user, monday, start=None):
        self.calls.append(("week", monday, start))

    def plan_day(self, db, user, on):
        self._check(user)
        self.calls.append(("day", on))
        return self.day

    def week_summary(self, db, user, monday):
        self.calls.append(("summary", monday))
        return NS(done=3, planned=4, cardio_minutes=60, strength_days=2)

    def logged_days(self, db, user, start, end):
        self._check(user)
        return sum(start <= d <= end for d in self.kcal)

    def day_total(self, db, user, on):
        return NS(kcal=self.kcal[on], protein=(80, 100), carbs=(0, 0), fat=(0, 0))

    def _check(self, user):
        if user.id in self.broken:
            raise ValueError(f"private details about {user.email}")


@pytest.fixture
def world(monkeypatch):
    w = World()
    fakes = {
        app.health: NS(access=w.access, weekly_review=w.weekly_review, message=lambda profile: None),
        app.meals: NS(day_total=w.day_total, logged_days=w.logged_days),
        app.exercise: NS(ensure_week=w.ensure_week, day=w.plan_day, week_summary=w.week_summary),
    }
    for package, fake in fakes.items():
        monkeypatch.setattr(package, "service", fake, raising=False)
        monkeypatch.setitem(sys.modules, package.__name__ + ".service", fake)
    return w


class Outbox(list):
    """A fake sender. Set `error` to make every send fail."""

    error = None

    def __call__(self, chat_id, text):
        if self.error:
            raise self.error
        self.append((chat_id, text))


@pytest.fixture
def outbox():
    return Outbox()


@pytest.fixture
def wednesday(at):
    at(2026, 12, 23, 7, 17)
    return date(2026, 12, 23)

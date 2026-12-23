from datetime import date, datetime, timedelta

import pytest
from sqlalchemy import func, select

from app import clock, demo
from app.exercise.seed import load as load_exercises
from app.foods import seed as foods_seed
from app.models import ExerciseCheck, Meal, PlanDay, Report, RewardRequest, StepDay, User, WeighIn


def test_sample_account(db, client):
    load_exercises(db)
    foods_seed.seed(db)
    demo.fill(db)
    demo.fill(db)  # the daily refresh

    assert db.scalar(select(func.count()).select_from(User).where(User.is_demo)) == 1
    assert db.scalar(select(func.max(WeighIn.date))) <= clock.today()
    assert db.scalar(select(func.count(Report.id))) == demo.WEEKS
    assert db.scalar(select(func.max(Meal.date))) == clock.today()
    done = db.scalar(select(func.count(PlanDay.id)).where(PlanDay.done_at.isnot(None)))
    assert done >= 10

    client.base_url = "https://testserver"
    assert client.post("/api/auth/demo").status_code == 200
    week_ago = clock.today() - timedelta(days=7)
    for path in ("profile", "target", "weigh-ins", f"calendar?month={clock.today():%Y-%m}", "progress",
                 f"meals?date={clock.today()}", f"plan/{week_ago}"):
        assert client.get(f"/api/{path}").status_code == 200, path
    assert client.get("/api/target").json()["target"]["mode"] == "gain"
    assert client.delete(f"/api/meals/{db.scalar(select(Meal.id).limit(1))}").status_code == 403


def moves(db):
    steps = db.execute(select(StepDay.date, StepDay.steps).order_by(StepDay.date)).all()
    checks = db.execute(select(ExerciseCheck.client_id, ExerciseCheck.date, ExerciseCheck.exercise, ExerciseCheck.reps,
                               ExerciseCheck.seconds, ExerciseCheck.at).order_by(ExerciseCheck.at)).all()
    return steps, checks


@pytest.mark.parametrize("today", [date(2026, 12, 21), date(2026, 12, 27)])  # a Monday has the least, a Sunday the most
def test_points_and_badges(db, client, monkeypatch, today):
    monkeypatch.setattr(clock, "now", lambda: datetime(today.year, today.month, today.day, 7, tzinfo=clock.MANILA))
    load_exercises(db)
    foods_seed.seed(db)
    demo.fill(db)
    first = moves(db)
    demo.fill(db)
    assert moves(db) == first
    steps, checks = first
    assert steps[-1].date == today and max(c.date for c in checks) < today
    assert len(steps) < (today - steps[0].date).days + 1  # rest days

    client.base_url = "https://testserver"
    assert client.post("/api/auth/demo").status_code == 200
    r = client.get("/api/rewards")
    assert r.status_code == 200, r.text
    data = r.json()
    assert 350 <= data["points"]["available"] == data["points"]["earned"]  # the first reward is near
    earned = [b["id"] for b in data["badges"] if b["earned_on"]]
    assert "first_check" in earned and "active_10" in earned
    assert 5 <= len(earned) < len(data["badges"])
    assert data["can_request"] is False and data["why_not"] and data["requests"] == []
    assert db.scalar(select(func.count(RewardRequest.id))) == 0

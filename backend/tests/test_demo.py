from datetime import timedelta

from sqlalchemy import func, select

from app import clock, demo
from app.exercise.seed import load as load_exercises
from app.foods import seed as foods_seed
from app.models import Meal, PlanDay, Report, User, WeighIn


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

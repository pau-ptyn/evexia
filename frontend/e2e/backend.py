"""The real API for browser tests, with its own database, a fake food reader and a fixed day.

    python e2e/backend.py serve    start with an empty database on port 8010
    python e2e/backend.py invite   print a new sign up code
    python e2e/backend.py history EMAIL   give a user four weeks of made-up exercise, weigh-ins, meals and a report
    python e2e/backend.py oldterms EMAIL   make a user one who agreed only to older terms
    python e2e/backend.py points EMAIL   give a user 1,050 points, all from the weeks before this one
    python e2e/backend.py owner PASSWORD   make the account that decides about rewards, and print its email
    python e2e/backend.py sample   fill the read-only sample account

It runs from the backend folder. Nothing here is used outside tests.
"""

import os
import sys
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2] / "backend"
DATABASE = "evexia_e2e"
OWNER = "owner@example.com"
START = datetime(2026, 12, 23, 2, 0, tzinfo=UTC)  # Wednesday 10:00 in Manila, a workout day in every plan

sys.path.insert(0, str(BACKEND))
os.chdir(BACKEND)
os.environ.update(
    APP_ENV="local", READER="fake", GEMINI_API_KEY="", WEB_ORIGIN=os.environ.get("WEB_ORIGIN", "http://localhost:5180"),
    TELEGRAM_BOT_TOKEN="", TELEGRAM_BOT_NAME="", TELEGRAM_WEBHOOK_SECRET="", DATABASE_URL="",
    # No email may ever leave a test. The month is large, so one test cannot use up the money of the next.
    OWNER_EMAIL=OWNER, RESEND_API_KEY="", REWARDS_MONTH_PESOS="100000",
)

from sqlalchemy import select, text  # noqa: E402

from app import clock  # noqa: E402
from app import db as appdb  # noqa: E402
from app.config import settings  # noqa: E402



def address(database: str) -> str:
    """The local Postgres, or the throwaway one that GitHub starts (E2E_POSTGRES_URL, without a database name)."""
    outside = os.environ.get("E2E_POSTGRES_URL")
    return appdb.normalise(f"{outside}/{database}") if outside else appdb.local_url(database)


os.environ["DATABASE_URL"] = address(DATABASE)
settings.cache_clear()
_began = datetime.now(UTC)
clock.now = lambda: START + (datetime.now(UTC) - _began)


def new_database() -> None:
    admin = appdb.make_engine(address("postgres")).execution_options(isolation_level="AUTOCOMMIT")
    with admin.connect() as c:
        c.execute(text(f"DROP DATABASE IF EXISTS {DATABASE} WITH (FORCE)"))
        c.execute(text(f"CREATE DATABASE {DATABASE}"))
    admin.dispose()

    from alembic import command
    from alembic.config import Config

    command.upgrade(Config(str(BACKEND / "alembic.ini")), "head")

    from app.exercise import seed as exercises
    from app.foods import seed as foods

    with appdb.session() as s:
        exercises.load(s)
    foods.main()


def history(s, user) -> None:
    """Exercise, weigh-ins, meals and a report before today, so every screen has something to show."""
    from app.health import service as health
    from app.models import Food, Meal, MealItem, Report, WeighIn

    today = clock.today()
    if health.access(user.profile).plan:
        exercise_weeks(s, user, today)
    goal = user.profile.goal
    kg = float(user.profile.start_kg)
    for ago in range(27, 0, -1):
        if ago % 3 == 1:
            continue
        shift = ago * 0.035 * (1 if goal == "lose" else -1) + (ago * 7 % 5 - 2) * 0.08
        s.merge(WeighIn(user_id=user.id, date=today - timedelta(days=ago), kg=round(kg + shift, 1)))
    names = ["White rice", "Chicken adobo", "Fried egg"]
    foods = {f.name: f for f in s.scalars(select(Food).where(Food.name.in_(names)))}
    from uuid import uuid4

    from app.foods.service import nutrition

    for ago in range(0, 8):
        meal = Meal(user_id=user.id, client_id=uuid4(), date=today - timedelta(days=ago), method="photo")
        s.add(meal)
        s.flush()
        for position, (name, low, high) in enumerate([(names[0], 150, 210), (names[1], 110, 170), (names[2], 45, 60)]):
            food = foods[name]
            n = nutrition(food, low, high)
            ranges = {f"{k}_{end}": v for k in ("kcal", "protein", "carbs", "fat")
                      for end, v in zip(("low", "high"), getattr(n, k), strict=True)}
            s.add(MealItem(meal_id=meal.id, position=position, food_id=food.id, name=food.name,
                           source_label=food.source_label, grams_low=low, grams_high=high, **ranges))
    s.add(Report(user_id=user.id, monday=clock.monday(today) - timedelta(days=7), body={
        "average_kg": round(kg, 1), "change_kg": -0.2 if goal == "lose" else 0.2, "days_logged": 5,
        "average_kcal_low": 1640, "average_kcal_high": 2010, "average_protein": 74, "workouts_done": 3,
        "workouts_planned": 4, "target_changed": False,
        "reason": "Your weight is changing at a good pace, so your target stays the same."}))
    s.commit()


def exercise_weeks(s, user, today: date) -> None:
    """Plans from four weeks ago on. Yesterday and a few other days are missed, the rest is done."""
    from sqlalchemy import delete

    from app.exercise import service as exercise
    from app.models import PlanDay, PlanWeek

    monday = clock.monday(today)
    s.execute(delete(PlanWeek).where(PlanWeek.user_id == user.id))
    for ago in range(4, -1, -1):
        week = exercise.ensure_week(s, user, monday - timedelta(weeks=ago))
        s.flush()
        for day in s.scalars(select(PlanDay).where(PlanDay.week_id == week.id, PlanDay.kind == "workout", PlanDay.date < today)):
            if day.date != today - timedelta(days=1) and day.date.day % 11 != 4:
                day.done_at = datetime(day.date.year, day.date.month, day.date.day, 10, tzinfo=UTC)
        s.flush()


def points(s, user) -> None:
    """Ten full weeks of 100 points, and 50 in the week before them."""
    from uuid import uuid4

    from app.models import ExerciseCheck, StepDay

    monday = clock.monday(clock.today())
    for weeks, days in [(n, (0, 1, 2, 3, 4)) for n in range(1, 11)] + [(11, (0, 1))]:
        for day in days:
            on = monday - timedelta(weeks=weeks) + timedelta(days=day)
            s.add(StepDay(user_id=user.id, date=on, steps=8400))
            s.add(ExerciseCheck(user_id=user.id, client_id=uuid4(), date=on, exercise="squat", reps=60, seconds=180,
                                at=datetime(on.year, on.month, on.day, 2, tzinfo=UTC)))
    on = monday - timedelta(weeks=11) + timedelta(days=2)
    s.add(ExerciseCheck(user_id=user.id, client_id=uuid4(), date=on, exercise="plank", reps=None, seconds=150,
                        at=datetime(on.year, on.month, on.day, 2, tzinfo=UTC)))
    s.commit()


def profile_of(s, user) -> None:
    from app.health import service as health
    from app.health.schemas import ProfileIn

    health.save_profile(s, user, ProfileIn(
        goal="gain", current_kg=58, goal_kg=64, height_cm=170, birth_date=date(1998, 1, 1), sex="male",
        activity="light", place="home", days_per_week=4, level="beginner", pregnant_or_breastfeeding=False,
        eating_disorder=False, kidney_disease=False, other_condition=False, doctor_ok=False))


def owner(s, password: str) -> None:
    from app.auth import service as auth
    from app.models import User

    if s.scalar(select(User.id).where(User.email == OWNER)) is None:
        user, _, _ = auth.signup(s, OWNER, password, auth.create_invite(s))
        profile_of(s, user)


def sample(s) -> None:
    from app.auth import service as auth
    from app.models import User

    auth.create_demo_user(s)
    user = s.scalar(select(User).where(User.is_demo))
    if user.profile:
        return
    profile_of(s, user)
    history(s, user)


def main() -> None:
    what = sys.argv[1]
    if what == "serve":
        new_database()
        import uvicorn

        uvicorn.run("app.main:app", port=int(os.environ.get("API_PORT", "8010")), log_level="warning")
        return
    with appdb.session() as s:
        if what == "invite":
            from app.auth import service

            print(service.create_invite(s))
        elif what == "history":
            from app.models import User

            history(s, s.scalar(select(User).where(User.email == sys.argv[2])))
        elif what == "oldterms":
            from app.models import User

            s.scalar(select(User).where(User.email == sys.argv[2])).terms_version = "2026-01-01"
            s.commit()
        elif what == "points":
            from app.models import User

            points(s, s.scalar(select(User).where(User.email == sys.argv[2])))
        elif what == "owner":
            owner(s, sys.argv[2])
            print(OWNER)
        elif what == "sample":
            sample(s)


if __name__ == "__main__":
    main()

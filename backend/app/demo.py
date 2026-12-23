"""Fill the read-only sample account with four weeks of made-up data: python -m app.demo

Everything is counted back from today, so run it once a day to keep the sample fresh.
"""

from datetime import date, datetime, time, timedelta
from uuid import uuid5

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app import clock
from app.auth import service as accounts
from app.exercise import service as exercise
from app.foods import service as foods
from app.health import service as health
from app.jobs import report
from app.meals import service as meals
from app.models import Food, Meal, MealItem, PlanDay, PlanWeek, Profile, Report, Target, User, WeighIn

START_KG, GOAL_KG = 58.0, 64.0
WEEKS = 4  # full weeks before this one
BREAKFAST = [("pandesal", 90), ("fried-egg", 50)]
LUNCHES = [
    [("white-rice", 220), ("chicken-adobo", 150)],
    [("white-rice", 220), ("sinigang-na-baboy", 300)],
    [("white-rice", 240), ("fried-bangus", 120)],
]
DINNERS = [
    [("white-rice", 220), ("tinolang-manok", 300), ("banana", 110)],
    [("white-rice", 220), ("ginisang-munggo", 250)],
]


def fill(db: Session) -> None:
    """Replace the sample data in one go, so visitors never see half of it."""
    accounts.create_demo_user(db)
    user = db.scalar(select(User).where(User.is_demo))
    today = clock.today()
    first = clock.monday(today) - timedelta(weeks=WEEKS)

    for table in (Meal, PlanWeek, Report, Target, WeighIn, Profile):
        db.execute(delete(table).where(table.user_id == user.id))
    db.expire(user)
    user.profile = Profile(goal="gain", start_kg=START_KG, goal_kg=GOAL_KG, height_cm=170,
                           birth_date=date(today.year - 26, 1, 15), sex="male", activity="light", place="home",
                           days_per_week=4, level="beginner")
    db.flush()

    days = [first + timedelta(days=n) for n in range((today - first).days + 1)]
    for n, on in enumerate(days):
        if n % 3 == 0:
            db.add(WeighIn(user_id=user.id, date=on, kg=round(START_KG + n * 0.03 + (0.1 if n % 2 else 0), 1)))
        if n % 6 != 5 or on == today:
            _eat(db, user, on, n, only_lunch=on == today)
    db.flush()
    _exercise(db, user, first, today)
    health.set_target(db, user, user.profile, first, "gain", START_KG)
    access = health.access(user.profile)
    for w in range(WEEKS):
        monday = first + timedelta(weeks=w)
        db.add(Report(user_id=user.id, monday=monday, body=report.build(db, user, access, monday, None)))
    db.commit()


def _eat(db: Session, user: User, on: date, n: int, only_lunch: bool) -> None:
    plates = [BREAKFAST, LUNCHES[n % len(LUNCHES)]] + ([] if only_lunch else [DINNERS[n % len(DINNERS)]])
    table = {f.slug: f for f in db.scalars(select(Food).where(Food.slug.in_({s for p in plates for s, _ in p})))}
    for number, (plate, hour) in enumerate(zip(plates, (7, 12, 19), strict=False)):
        meal = Meal(user_id=user.id, client_id=uuid5(user.id, f"{on} {number}"), date=on, method="photo",
                    created_at=datetime.combine(on, time(hour), clock.MANILA))
        for position, (slug, grams) in enumerate(plate):
            food, low, high = table[slug], grams * 0.85, grams * 1.15
            total = foods.nutrition(food, low, high)
            meal.items.append(MealItem(
                position=position, food_id=food.id, name=food.name, source_label=food.source_label,
                grams_low=low, grams_high=high,
                **{f"{k}_{end}": getattr(total, k)[i] for k in meals.NUTRIENTS for i, end in enumerate(("low", "high"))}))
        db.add(meal)


def _exercise(db: Session, user: User, first: date, today: date) -> None:
    for w in range(WEEKS + 2):  # next week too, so Monday has a plan before the morning refresh
        exercise.ensure_week(db, user, first + timedelta(weeks=w))
    past = db.scalars(select(PlanDay).join(PlanWeek).where(
        PlanWeek.user_id == user.id, PlanDay.date < today, PlanDay.kind == "workout").order_by(PlanDay.date))
    for n, day in enumerate(past):
        if n % 5 != 3:  # a few missed days, like a real person
            day.done_at = datetime.combine(day.date, time(18), clock.MANILA)
    db.flush()


if __name__ == "__main__":
    from app.db import session

    try:
        with session() as s:
            fill(s)
    except Exception as e:  # noqa: BLE001 - this runs in public logs, and the full error can hold private values
        raise SystemExit(f"Sample account: stopped by {type(e).__name__}") from None
    print("Sample account is up to date.")

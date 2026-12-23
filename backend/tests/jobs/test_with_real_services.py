"""The jobs with the real health, meals and exercise services, to notice when they stop fitting together."""

from datetime import date, timedelta
from uuid import uuid4

import pytest
from sqlalchemy import select

from app.exercise import seed
from app.exercise import service as exercise
from app.jobs import morning, night, weekly
from app.models import Meal, MealItem, PlanWeek, Report, Target, WeighIn

MONDAY = date(2026, 12, 21)


@pytest.fixture
def user(db, make_user, link):
    seed.load(db)
    db.commit()
    return link(make_user(goal="gain"))


def add_meal(db, user, on):
    ranges = dict(kcal_low=1800, kcal_high=2000, protein_low=80, protein_high=90,
                  carbs_low=1, carbs_high=2, fat_low=1, fat_high=2)
    db.add(Meal(user_id=user.id, client_id=uuid4(), date=on, method="search", items=[
        MealItem(position=0, name="Rice", source_label="USDA", grams_low=1, grams_high=2, **ranges)]))
    db.commit()


def test_weekly(db, user, outbox, at):
    db.add(Target(user_id=user.id, starts_on=date(2026, 12, 1), mode="gain", kcal=2500, kcal_low=2400,
                  kcal_high=2600, maintenance_kcal=2200, reason="First target."))
    db.add_all([WeighIn(user_id=user.id, date=MONDAY + timedelta(days=d), kg=58) for d in range(-7, 7)])
    add_meal(db, user, date(2026, 12, 23))
    at(2026, 12, 28, 0, 40)
    counts = weekly.run(db, outbox)
    assert counts == {"sent": 1}
    body = db.scalar(select(Report.body).where(Report.user_id == user.id))
    assert (body["average_kg"], body["change_kg"], body["average_protein"]) == (58, 0, 85)
    assert (body["average_kcal_low"], body["average_kcal_high"], body["days_logged"]) == (1800, 2000, 1)
    assert body["target_changed"] and "raised" in body["reason"]
    assert db.scalar(select(PlanWeek.monday).where(PlanWeek.user_id == user.id)) == date(2026, 12, 28)


def test_restricted_user_gets_nothing_about_food_or_weight(db, make_user, link, user, outbox, at):
    user.profile.eating_disorder = True
    db.commit()
    at(2026, 12, 27, 18, 17)
    assert weekly.run(db, outbox) == {"sent": 1}
    assert set(db.scalar(select(Report.body))) == {"workouts_done", "workouts_planned"}
    at(2026, 12, 27, 20, 17)
    assert night.run(db, outbox) == {"skipped": 1}


def test_morning_and_night(db, user, outbox, at):
    at(2026, 12, 23, 7, 17)
    week = exercise.ensure_week(db, user, MONDAY)
    workout = next(d for d in week.days if d.kind == "workout")
    at(workout.date.year, workout.date.month, workout.date.day, 7, 17)
    assert morning.run(db, outbox) == {"sent": 1}
    assert workout.title in outbox[0][1]
    at(workout.date.year, workout.date.month, workout.date.day, 20, 17)
    add_meal(db, user, workout.date)
    assert night.run(db, outbox) == {"skipped": 1}


def test_pregnant_user_gets_no_calories(db, user, outbox, at):
    user.profile.pregnant_or_breastfeeding = True
    db.commit()
    add_meal(db, user, date(2026, 12, 23))
    at(2026, 12, 28, 0, 17)
    weekly.run(db, outbox)
    assert not any("kcal" in text for _, text in outbox)
    assert set(db.scalar(select(Report.body))) == {"days_logged"}


def test_late_weekly_job_keeps_a_goal_set_after_midnight(db, user, outbox, at):
    db.add(Target(user_id=user.id, starts_on=date(2026, 12, 1), mode="gain", kcal=2500, kcal_low=2400,
                  kcal_high=2600, maintenance_kcal=2200, reason="First target."))
    db.add_all([WeighIn(user_id=user.id, date=MONDAY + timedelta(days=d), kg=user.profile.goal_kg + 1)
                for d in range(-7, 7)])
    user.profile.goal_kg += 5  # chosen at 00:10 on Monday
    db.add(Target(user_id=user.id, starts_on=date(2026, 12, 28), mode="gain", kcal=2600, kcal_low=2500,
                  kcal_high=2700, maintenance_kcal=2300, reason="New goal."))
    db.commit()
    at(2026, 12, 28, 0, 40)
    weekly.run(db, outbox)
    assert user.profile.goal == "gain"
    assert db.scalars(select(Target).where(Target.user_id == user.id)).all()[-1].reason
    assert len(db.scalars(select(Target).where(Target.user_id == user.id)).all()) == 2

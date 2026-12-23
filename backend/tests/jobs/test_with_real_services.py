"""The jobs with the real health, meals and exercise services, to notice when they stop fitting together."""

from datetime import date, timedelta
from uuid import uuid4

import pytest
from sqlalchemy import select

from app.exercise import seed
from app.exercise import service as exercise
from app.jobs import morning, night, report, weekly
from app.models import Meal, MealItem, PlanDay, PlanWeek, Report, Target, WeighIn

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
    at(2026, 12, 28, 0, 17)
    assert weekly.run(db, outbox) == {"sent": 1}
    assert set(db.scalar(select(Report.body))) == {"workouts_done", "workouts_planned"}
    at(2026, 12, 28, 20, 17)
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


def two_weeks(db, user, before, after):
    """A target from 1 December, and a weigh-in every day of the last two weeks."""
    db.add(Target(user_id=user.id, starts_on=date(2026, 12, 1), mode="gain", kcal=2500, kcal_low=2400,
                  kcal_high=2600, maintenance_kcal=2200, reason="First target."))
    db.add_all([WeighIn(user_id=user.id, date=MONDAY + timedelta(days=d), kg=before if d < 0 else after)
                for d in range(-7, 7)])
    db.commit()


@pytest.mark.parametrize("module, name", [(exercise, "ensure_week"), (report, "build")])
@pytest.mark.parametrize("at_goal, words", [(False, "raised your target by 100 kcal"), (True, "reached your goal")])
def test_a_rerun_after_a_failure_still_tells_what_changed(
        db, user, outbox, at, monkeypatch, module, name, at_goal, words):
    kg = user.profile.goal_kg if at_goal else 58
    two_weeks(db, user, kg, kg)
    at(2026, 12, 28, 0, 17)

    def fail(*_, **__):
        raise RuntimeError

    with monkeypatch.context() as m:
        m.setattr(module, name, fail)
        assert weekly.run(db, outbox) == {"error RuntimeError": 1}
    assert outbox == []
    at(2026, 12, 28, 2, 17)
    assert weekly.run(db, outbox) == {"sent": 1}
    body = db.scalar(select(Report.body))
    assert body["target_changed"] and words in body["reason"] and words in outbox[0][1]
    assert len(db.scalars(select(Target)).all()) == 2  # changed once
    assert len(db.scalars(select(PlanDay)).all()) == 7


def test_a_fast_loss_is_the_first_thing_said(db, user, outbox, at):
    two_weeks(db, user, 62, 57)
    at(2026, 12, 28, 0, 17)
    weekly.run(db, outbox)
    assert outbox[0][1].splitlines()[2].startswith("Your recent weigh-ins show a quick drop in weight. Please talk to a doctor")


@pytest.mark.parametrize("already", [True, False])
def test_a_very_low_weight_says_to_see_a_doctor(db, user, outbox, at, already):
    """`already`: the app has seen this weight before the job. If not, the review notices it."""
    kg = 15.5 * (user.profile.height_cm / 100) ** 2
    two_weeks(db, user, kg, kg)
    if already:
        user.profile.start_kg = kg
        db.commit()
    at(2026, 12, 28, 0, 17)
    weekly.run(db, outbox)
    text = outbox[0][1]
    assert text.splitlines()[2].startswith("Your weight is very low for your height. Please talk to a doctor")
    assert "kcal" not in text
    assert not {"reason", "target_changed"} & db.scalar(select(Report.body)).keys()
    user.profile.eating_disorder = True  # answered later, so the old report must hide it too
    assert "doctor_note" not in exercise.reports(db, user)[0]["body"]

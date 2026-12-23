"""Saving a profile with the real exercise planner."""

import sys
from datetime import date, timedelta

import pytest
from sqlalchemy import select

import app.exercise
from app.exercise import service as real
from app.exercise.seed import load
from app.models import PlanDay, PlanWeek

SUNDAY = date(2026, 12, 6)


@pytest.fixture
def save(db, make_user, sign_in, answers, weeks_made, monkeypatch):
    monkeypatch.setitem(sys.modules, "app.exercise.service", real)
    monkeypatch.setattr(app.exercise, "service", real)
    load(db)
    user = make_user()
    api = sign_in(user)

    def use(**changes) -> list[PlanDay]:
        assert api.put("/api/profile", json=answers(**changes)).status_code == 200
        return list(db.scalars(select(PlanDay).join(PlanWeek).where(PlanWeek.user_id == user.id)
                               .order_by(PlanDay.date)))

    return use


def test_sunday_signup_also_gets_next_week(save):
    assert [d.date for d in save()] == [SUNDAY + timedelta(days=n) for n in range(8)]


def test_new_choices_change_the_open_days(save, set_day):
    set_day(SUNDAY + timedelta(days=1))
    assert sum(d.kind == "workout" for d in save(days_per_week=3)) == 3
    assert sum(d.kind == "workout" for d in save(days_per_week=5)) == 5


def test_other_changes_keep_the_plan(save, set_day):
    set_day(SUNDAY + timedelta(days=1))
    first = [d.id for d in save()]
    assert [d.id for d in save(goal_kg=56)] == first

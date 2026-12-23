from datetime import date, timedelta

import pytest
from sqlalchemy import select

from app.health import service
from app.health.schemas import ProfileIn
from app.models import Profile, Target, WeighIn

START = date(2026, 12, 6)
ON = START + timedelta(days=14)


@pytest.fixture
def person(db, make_user, answers, set_day):
    """person(first, last, ...) starts on START, weighs `first` in one week and `last` in the next."""

    def make(first=60.0, last=60.0, n1=4, n2=4, **changes):
        user = make_user()
        service.save_profile(db, user, ProfileIn(**answers(**changes)))
        weigh(db, user, ON - timedelta(days=13), first, n1)
        weigh(db, user, ON - timedelta(days=6), last, n2)
        set_day(ON)
        return user

    return make


def weigh(db, user, start, kg, n):
    db.add_all(WeighIn(user_id=user.id, date=start + timedelta(days=i), kg=kg) for i in range(n))
    db.commit()


def test_too_slow_lowers_by_100(db, person):
    user = person()
    r = service.weekly_review(db, user, ON)
    assert r.changed and r.trend_kg == 0
    assert (r.target.kcal, r.target.starts_on) == (1598, ON)  # 1698 - 100; the lowest allowed is 1997.95 x 0.8 = 1598.36
    assert service.current_target(db, user, ON) is r.target
    assert service.current_target(db, user, ON - timedelta(days=1)).kcal == 1698


def test_too_fast_raises_by_100(db, person):
    r = service.weekly_review(db, person(60, 59.5), ON)  # 0.83% in a week
    assert r.changed and r.target.kcal == 1798 and r.trend_kg == -0.5


def test_inside_the_aim_changes_nothing(db, person):
    r = service.weekly_review(db, person(60, 59.8), ON)  # 0.33%
    assert not r.changed and r.target.kcal == 1698 and r.reason


@pytest.mark.parametrize("n1, n2", [(0, 1), (0, 0), (4, 3), (3, 4)])
def test_too_few_weigh_ins_keeps_the_target_and_says_why(db, person, n1, n2):
    r = service.weekly_review(db, person(n1=n1, n2=n2), ON)
    assert not r.changed and r.target.kcal == 1698 and r.trend_kg is None
    assert "4 weigh-ins" in r.reason


def test_thirteen_days_is_too_soon(db, person):
    user = person()
    weigh(db, user, ON - timedelta(days=9), 60, 3)
    r = service.weekly_review(db, user, ON - timedelta(days=1))
    assert not r.changed and "14 days" in r.reason


def test_changes_at_most_once_in_14_days_and_never_past_the_limit(db, person):
    user = person()
    assert service.weekly_review(db, user, ON).changed
    assert not service.weekly_review(db, user, ON).changed  # the job ran twice
    weigh(db, user, ON + timedelta(days=1), 60, 4)
    r = service.weekly_review(db, user, ON + timedelta(days=7))
    assert not r.changed and "14 days" in r.reason
    weigh(db, user, ON + timedelta(days=8), 60, 4)
    r = service.weekly_review(db, user, ON + timedelta(days=14))
    assert not r.changed and r.target.kcal == 1598 and "limit" in r.reason


def test_gain_goes_up_when_too_slow(db, person):
    r = service.weekly_review(db, person(goal="gain", goal_kg=63), ON)
    assert r.changed and r.target.kcal == 2398  # 2297.95 rounds to 2298, + 100


@pytest.mark.parametrize("goal, goal_kg, last", [("lose", 59.5, 59.5), ("gain", 60.5, 60.5)])
def test_goal_reached_switches_to_maintenance(db, person, goal, goal_kg, last):
    user = person(60, last, goal=goal, goal_kg=goal_kg)
    r = service.weekly_review(db, user, ON)
    assert r.changed and r.target.mode == "maintain" and "new goal" in r.reason
    assert service.get_profile(db, user).goal == "maintain"
    assert not service.weekly_review(db, user, ON).changed


def test_one_low_weigh_in_is_not_reaching_the_goal(db, person):
    r = service.weekly_review(db, person(60, 55, n2=1), ON)
    assert not r.changed and r.target.mode == "lose"


def test_loss_stops_when_daily_need_falls_to_the_minimum(db, person):
    # Start: (475+906.25-350-161) x 1.4 = 1218.35. At 45.5 kg: (455+395.25) x 1.4 = 1190.35
    user = person(46, 45.5, current_kg=47.5, goal_kg=42, height_cm=145, birth_date="1956-01-01", activity="sitting")
    assert service.current_target(db, user, START).mode == "lose"
    r = service.weekly_review(db, user, ON)
    assert r.changed and r.target.mode == "maintain" and r.target.maintenance_kcal == 1190
    assert "doctor" in r.reason


def test_underweight_stops_loss_without_waiting(db, person):
    user = person(60, 47, n1=0, n2=1)
    r = service.weekly_review(db, user, ON)
    assert r.changed and r.target.mode == "maintain" and "doctor" in r.reason


def test_restricted_user_gets_no_target(db, person):
    user = person()
    db.get(Profile, user.id).pregnant_or_breastfeeding = True
    db.commit()
    r = service.weekly_review(db, user, ON)
    assert (r.changed, r.target, r.trend_kg) == (False, None, None) and r.reason
    assert all(db.scalars(select(Target.ended).where(Target.user_id == user.id)))


def test_no_profile(db, make_user):
    r = service.weekly_review(db, make_user(), ON)
    assert not r.changed and r.target is None


def test_a_failure_leaves_nothing_half_done(db, person, monkeypatch):
    user = person(60, 59.5, goal_kg=59.5)

    def fail(*_, **__):
        raise RuntimeError

    monkeypatch.setattr(service, "_set_target", fail)
    with pytest.raises(RuntimeError):
        service.weekly_review(db, user, ON)
    db.commit()  # what a job does next, for another user
    assert service.get_profile(db, user).goal == "lose"
    assert service.current_target(db, user, ON).mode == "lose"

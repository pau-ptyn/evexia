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


@pytest.mark.parametrize("goal, goal_kg, last", [("lose", 58, 57.9), ("gain", 61, 61.1)])
def test_the_latest_weight_past_the_goal_is_enough_when_there_are_few_weigh_ins(db, person, goal, goal_kg, last):
    r = service.weekly_review(db, person(60, last, n2=1, goal=goal, goal_kg=goal_kg), ON)
    assert r.changed and r.target.mode == "maintain" and "new goal" in r.reason


def test_an_old_weight_past_the_goal_counts_too(db, person):
    r = service.weekly_review(db, person(57.9, 0, n1=2, n2=0, goal_kg=58), ON)
    assert r.changed and r.target.mode == "maintain"


def test_the_average_decides_when_there_are_enough_weigh_ins(db, person):
    user = person(60, 59, goal_kg=58.5)
    weigh(db, user, ON - timedelta(days=1), 58.4, 1)
    assert service.weekly_review(db, user, ON).target.mode == "lose"


# Losing weight fast


def set_kcal(db, user, kcal):
    service.current_target(db, user, ON).kcal = kcal
    db.commit()


def test_a_fast_loss_says_to_see_a_doctor_and_raises_the_target(db, person):
    user = person(60, 56, goal_kg=50)
    r = service.weekly_review(db, user, ON)
    assert r.changed and r.target.kcal == 1798 and r.trend_kg == -4
    assert "doctor" in r.reason and "raised your target by 100 kcal" in r.reason
    assert "doctor" in service.page_message(db, user)


def test_a_fast_loss_never_lowers_the_target(db, person):
    user = person(60, 56, goal_kg=50)
    set_kcal(db, user, 1998)  # daily need at 56 kg is 1936
    r = service.weekly_review(db, user, ON)
    assert not r.changed and r.target.kcal == 1998 and "doctor" in r.reason


def test_a_fast_loss_past_the_goal_ends_the_cut_without_lowering(db, person):
    user = person(60, 56, goal_kg=57)
    set_kcal(db, user, 1998)
    r = service.weekly_review(db, user, ON)
    assert (r.target.mode, r.target.kcal) == ("maintain", 1998)
    assert r.target.kcal_low <= 1998 <= r.target.kcal_high and "doctor" in r.reason


@pytest.mark.parametrize("n1, n2", [(4, 4), (1, 1)])
def test_a_fast_loss_is_noticed_while_keeping_weight(db, person, n1, n2):
    user = person(52, 49, n1=n1, n2=n2, goal="maintain", current_kg=52, goal_kg=52)
    r = service.weekly_review(db, user, ON)
    assert not r.changed and "doctor" in r.reason and "steady" not in r.reason


def test_a_fast_loss_into_underweight_still_stops_the_plan(db, person):
    user = person(60, 47)
    r = service.weekly_review(db, user, ON)
    assert r.changed and r.target.mode == "maintain" and "quick" in r.reason
    assert "steady" not in r.reason + r.target.reason


def test_a_slow_loss_or_an_old_one_is_not_fast(db, person):
    assert "doctor" not in service.weekly_review(db, person(60, 57.1, goal_kg=50), ON).reason  # 4.8%
    user = person(57, 57, goal_kg=50, current_kg=57)
    weigh(db, user, ON - timedelta(days=43), 61, 1)
    assert service.page_message(db, user) is None


def test_too_fast_under_the_doctor_line_never_lowers_either(db, person):
    user = person(60, 57.5, goal_kg=50)  # 4.2%; daily need is 1959
    set_kcal(db, user, 1998)
    r = service.weekly_review(db, user, ON)
    assert not r.changed and r.target.kcal == 1998


def test_a_larger_raise_says_its_real_size(db, person):
    """The largest cut comes first, so a raise can be more than 100."""
    user = person(100, 107, current_kg=100, goal_kg=80, height_cm=170, sex="male", activity="very_active")
    set_kcal(db, user, 3335)  # need at 107 kg is 3975, and the largest cut is 500
    r = service.weekly_review(db, user, ON)
    assert r.target.kcal == 3475 and "raised your target by 140 kcal" in r.reason and "limit" in r.reason


def test_a_very_low_weight_ends_the_target(db, person):
    user = person(42, 40.5, current_kg=42, goal="gain", goal_kg=50)  # BMI 15.8
    r = service.weekly_review(db, user, ON)
    assert (r.changed, r.target) == (False, None) and "doctor" in r.reason
    assert service.current_target(db, user, ON) is None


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

    monkeypatch.setattr(service, "set_target", fail)
    with pytest.raises(RuntimeError):
        service.weekly_review(db, user, ON)
    db.commit()  # what a job does next, for another user
    assert service.get_profile(db, user).goal == "lose"
    assert service.current_target(db, user, ON).mode == "lose"

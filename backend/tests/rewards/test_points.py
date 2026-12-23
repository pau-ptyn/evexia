from datetime import date, timedelta

import pytest
from sqlalchemy import event

from app.rewards import points

MONDAY = date(2026, 12, 21)
TODAY = date(2026, 12, 23)
FULL = [("squat", 60, 60)]  # 12 points


def day(n: int) -> date:
    return MONDAY + timedelta(days=n)


def one(steps=0, checks=()) -> points.DayPoints:
    """The points of a single day."""
    [d] = points.day_points({MONDAY: steps}, [(MONDAY, *c) for c in checks])
    return d


def badge(badges: list[dict], id: str) -> dict:
    return next(b for b in badges if b["id"] == id)


def worked_out(steps: dict, checks=()) -> list[dict]:
    checks = list(checks)
    return points.badges(points.day_points(steps, checks), checks)


# One day


@pytest.mark.parametrize("steps, want", [(999, 0), (1000, 1), (1999, 1), (7999, 7), (8000, 8), (9000, 8), (100_000, 8)])
def test_steps(steps, want):
    d = one(steps)
    assert (d.steps, d.step_points, d.exercise_points, d.points) == (steps, want, 0, want)


@pytest.mark.parametrize("checks, want", [
    ([("squat", 4, 60)], 0),
    ([("squat", 5, 60)], 1),
    ([("squat", 2, 60), ("squat", 3, 60)], 1),
    ([("squat", 2, 60), ("push_up", 3, 60)], 1),
    ([("squat", 9, 60)], 1),
])
def test_reps_of_the_day_count_together(checks, want):
    assert one(checks=checks).exercise_points == want


def test_no_more_reps_than_seconds_in_each_check():
    d = one(checks=[("squat", 50, 4), ("push_up", 3, 100)])
    assert (d.squats, d.push_ups, d.exercise_points) == (4, 3, 1)


@pytest.mark.parametrize("checks, want", [
    ([("plank", None, 14)], 0),
    ([("plank", None, 15)], 1),
    ([("plank", None, 7), ("side_plank", None, 8)], 1),
    ([("plank", None, 29)], 1),
])
def test_plank_seconds_of_the_day_count_together(checks, want):
    assert one(checks=checks).exercise_points == want


def test_reps_and_seconds_are_not_mixed():
    assert one(checks=[("squat", 4, 60), ("plank", None, 14)]).exercise_points == 0


@pytest.mark.parametrize("seconds, want", [(29, 11), (30, 12), (45, 12)])
def test_exercise_limit_is_for_reps_and_planks_together(seconds, want):
    assert one(checks=[("squat", 25, 60), ("push_up", 25, 60), ("plank", None, seconds)]).exercise_points == want


def test_at_most_20_a_day():
    d = one(50_000, [("squat", 500, 600), ("plank", None, 3600)])
    assert (d.step_points, d.exercise_points, d.points) == (8, 12, 20)


def test_only_days_with_activity_oldest_first():
    days = points.day_points({day(2): 500, day(1): 0}, [(day(0), "squat", 1, 5)])
    assert [d.date for d in days] == [day(0), day(2)]
    assert [d.points for d in days] == [0, 0]


# The week


def full_days(numbers) -> tuple[dict, list]:
    return {day(n): 8000 for n in numbers}, [(day(n), *c) for n in numbers for c in FULL]


def test_a_full_week_gives_nothing_more():
    days = points.day_points(*full_days([6, 5, 4, 3, 2, 1, 0]))
    assert [d.points for d in days] == [20, 20, 20, 20, 20, 0, 0]
    assert (days[6].step_points, days[6].exercise_points) == (8, 12)


def test_the_day_that_fills_the_week_gets_the_rest():
    steps, checks = full_days([1, 2, 3, 4, 5])
    days = points.day_points(steps | {day(0): 3000}, checks)
    assert [d.points for d in days] == [3, 20, 20, 20, 20, 17]


def test_sunday_is_the_old_week_and_monday_a_new_one():
    days = points.day_points(*full_days(range(8)))
    assert [d.points for d in days[-2:]] == [0, 20]


# Badges


def test_badges_in_order_with_nothing_yet():
    got = points.badges([], [])
    assert [(b["id"], b["need"]) for b in got] == [
        ("first_check", 1), ("squats_100", 100), ("push_ups_100", 100), ("plank_60", 60), ("steps_5000", 5000),
        ("steps_100000", 100_000), ("active_10", 10), ("points_500", 500)]
    assert got[0] == {"id": "first_check", "name": "First stitch", "text": "Save your first camera check",
                      "have": 0, "need": 1, "earned_on": None}
    assert all(b["have"] == 0 and b["earned_on"] is None for b in got)


@pytest.mark.parametrize("exercise, id", [("squat", "squats_100"), ("push_up", "push_ups_100")])
def test_reps_in_all(exercise, id):
    checks = [(day(0), exercise, 60, 60), (day(1), exercise, 60, 39)]
    assert badge(worked_out({}, checks), id) | {"name": "", "text": ""} == {
        "id": id, "name": "", "text": "", "have": 99, "need": 100, "earned_on": None}
    b = badge(worked_out({}, [*checks, (day(3), exercise, 1, 5), (day(4), exercise, 50, 50)]), id)
    assert (b["have"], b["earned_on"]) == (100, day(3))


def test_first_check_is_the_oldest_date():
    b = badge(worked_out({day(0): 5000}, [(day(4), "squat", 1, 5), (day(2), "plank", None, 1)]), "first_check")
    assert (b["have"], b["earned_on"]) == (1, day(2))


def test_plank_must_be_one_hold():
    short = [(day(0), "plank", None, 59), (day(0), "side_plank", None, 59)]
    b = badge(worked_out({}, short), "plank_60")
    assert (b["have"], b["earned_on"]) == (59, None)
    later = [(day(1), "side_plank", None, 60), (day(2), "plank", None, 90), (day(3), "squat", 5, 300)]
    b = badge(worked_out({}, short + later), "plank_60")
    assert (b["have"], b["earned_on"]) == (60, day(1))


def test_5000_steps_must_be_one_day():
    b = badge(worked_out({day(0): 4999, day(1): 4000}), "steps_5000")
    assert (b["have"], b["earned_on"]) == (4999, None)
    b = badge(worked_out({day(0): 4999, day(1): 5000, day(2): 9000}), "steps_5000")
    assert (b["have"], b["earned_on"]) == (5000, day(1))


def test_100000_steps_in_all_have_no_day_limit():
    b = badge(worked_out({day(0): 60_000, day(1): 39_999}), "steps_100000")
    assert (b["have"], b["earned_on"]) == (99_999, None)
    b = badge(worked_out({day(0): 60_000, day(1): 39_999, day(2): 1, day(3): 5}), "steps_100000")
    assert (b["have"], b["earned_on"]) == (100_000, day(2))


def test_ten_days_with_a_point():
    steps = {day(n): 1000 for n in range(9)} | {day(9): 999}
    assert badge(worked_out(steps), "active_10")["have"] == 9
    b = badge(worked_out(steps | {day(12): 1000, day(13): 1000}), "active_10")
    assert (b["have"], b["earned_on"]) == (10, day(12))


def test_500_points_use_the_week_limit():
    steps, checks = full_days(range(7 * 4 + 4))
    b = badge(worked_out(steps, checks), "points_500")
    assert (b["have"], b["earned_on"]) == (480, None)
    steps, checks = full_days(range(7 * 5))
    b = badge(worked_out(steps, checks), "points_500")
    assert (b["have"], b["earned_on"]) == (500, day(7 * 4 + 4))


# From the database


def test_rules():
    assert points.RULES == {"steps_per_point": 1000, "reps_per_point": 5, "seconds_per_point": 15, "steps_max": 8,
                            "exercise_max": 12, "day_max": 20, "week_max": 100}


def test_nothing_saved(db, me):
    s = points.summary(db, me)
    assert (s.earned, s.week_total, s.days) == (0, 0, [])
    assert s.today == {"steps": 0, "exercise": 0, "total": 0}
    assert len(s.badges) == 8


def test_summary(db, me, add_steps, add_check):
    add_steps(me, day(-1), 3000)  # Sunday, so not this week
    add_steps(me, day(0), 2000)
    add_steps(me, TODAY, 4500)
    add_check(me, TODAY, "squat", 10, 30)
    add_check(me, TODAY, "side_plank", None, 15)
    s = points.summary(db, me)
    assert (s.earned, s.week_total) == (12, 9)
    assert s.today == {"steps": 4, "exercise": 3, "total": 7}
    assert s.days[-1] == points.DayPoints(date=TODAY, steps=4500, squats=10, push_ups=0, plank_seconds=15,
                                          step_points=4, exercise_points=3, points=7)
    assert [d.date for d in s.days] == [day(-1), day(0), TODAY]
    assert badge(s.badges, "first_check")["earned_on"] == TODAY


def test_today_can_be_given(db, me, add_steps):
    add_steps(me, day(-1), 3000)
    s = points.summary(db, me, day(-1))
    assert (s.week_total, s.today["total"]) == (3, 3)


def test_today_in_a_full_week(db, me, add_steps, add_check):
    for n in range(6):
        add_steps(me, day(n), 8000)
        add_check(me, day(n), "squat", 60, 60)
    s = points.summary(db, me, day(5))
    assert s.today == {"steps": 8, "exercise": 12, "total": 0}
    assert (s.earned, s.week_total) == (100, 100)


def test_other_people_do_not_count(db, me, make_user, add_steps, add_check):
    other = make_user(goal="gain")
    add_steps(other, TODAY, 8000)
    add_check(other, TODAY, "squat", 60, 60)
    s = points.summary(db, me)
    assert (s.earned, s.days, badge(s.badges, "first_check")["have"]) == (0, [], 0)


def test_deleting_a_check_or_steps_lowers_the_points(db, me, add_steps, add_check):
    steps = add_steps(me, TODAY, 2000)
    check = add_check(me, TODAY, "squat", 10, 30)
    assert points.summary(db, me).earned == 4
    db.delete(check)
    db.commit()
    s = points.summary(db, me)
    assert (s.earned, badge(s.badges, "first_check")["earned_on"]) == (2, None)
    db.delete(steps)
    db.commit()
    assert points.summary(db, me).earned == 0


def test_two_queries_for_any_number_of_days(db, me, add_steps, add_check):
    for n in range(-20, 0):
        add_steps(me, day(n), 1000)
        add_check(me, day(n), "squat", 5, 10)
    seen = []
    count = lambda *args: seen.append(args[2])
    event.listen(db.get_bind(), "before_cursor_execute", count)
    try:
        points.summary(db, me)
    finally:
        event.remove(db.get_bind(), "before_cursor_execute", count)
    assert len([q for q in seen if q.startswith("SELECT")]) == 2

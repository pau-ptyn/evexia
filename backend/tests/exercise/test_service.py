from datetime import UTC, datetime, time, timedelta

import pytest
from sqlalchemy import delete, func, select

from app.errors import ApiError
from app.exercise import service
from app.models import PlanDay, PlanWeek

from .conftest import MONDAY

WEEK = timedelta(days=7)


def on(n):
    return MONDAY + timedelta(days=n)


def finish(db, week):
    for d in week.days:
        if d.kind == "workout":
            d.done_at = datetime(2026, 1, 1, tzinfo=UTC)
    db.commit()


def reps(week):
    return max(i.reps or 0 for d in week.days for i in d.items)


def test_week_is_saved_once(seeded, make_user):
    u = make_user(goal="gain")
    first = service.ensure_week(seeded, u, MONDAY)
    ids = [d.id for d in first.days]
    u.profile.days_per_week = 6
    again = service.ensure_week(seeded, u, MONDAY)
    assert again.id == first.id and [d.id for d in again.days] == ids
    assert len(ids) == 7
    assert seeded.scalar(select(func.count()).select_from(PlanDay)) == 7


def test_starting_midweek_plans_only_the_days_left(seeded, make_user):
    w = service.ensure_week(seeded, make_user(goal="gain"), MONDAY, start=MONDAY + timedelta(days=3))
    assert [d.date.weekday() for d in w.days] == [3, 4, 5, 6]
    assert sum(d.kind == "workout" for d in w.days) == 2


def test_the_rest_of_the_week_comes_back_after_a_restriction_ends(seeded, make_user):
    """A restriction deletes the unfinished days from that day on (app.health.service)."""
    u = make_user(goal="gain")
    w = service.ensure_week(seeded, u, MONDAY)
    kept = [d.id for d in w.days[:2]]
    seeded.execute(delete(PlanDay).where(PlanDay.week_id == w.id, PlanDay.date >= on(2)))
    seeded.commit()
    for _ in range(2):
        w = service.ensure_week(seeded, u, MONDAY, start=on(3))
        assert [d.date for d in w.days] == [on(0), on(1), on(3), on(4), on(5), on(6)]
        assert [d.id for d in w.days[:2]] == kept


def test_calling_again_without_a_start_does_not_add_past_days(seeded, make_user):
    u = make_user(goal="gain")
    service.ensure_week(seeded, u, MONDAY, start=on(3))
    assert len(service.ensure_week(seeded, u, MONDAY).days) == 4


def test_rebuild_replaces_only_unfinished_days_from_today(seeded, make_user):
    u = make_user(goal="gain")
    w = service.ensure_week(seeded, u, MONDAY)
    w.days[1].done_at = datetime(2026, 12, 22, tzinfo=UTC)  # leg day, finished today
    seeded.commit()
    kept = [d.id for d in w.days[:2]]
    u.profile.place, u.profile.days_per_week = "gym", 6
    for _ in range(2):
        w = service.rebuild_week(seeded, u, on(1))
        assert [d.id for d in w.days[:2]] == kept
        assert w.days[0].title == "Push day at home"
        assert [d.title for d in w.days[2:]] == [
            "Pull day at the gym", "Leg day at the gym", "Push day at the gym", "Walk and stretch", "Rest day"]
    assert w.days[1].done_at


def test_rebuild_does_not_repeat_the_muscles_finished_yesterday(seeded, make_user):
    u = make_user(goal="gain", days_per_week=5)
    w = service.ensure_week(seeded, u, MONDAY)
    w.days[0].done_at = datetime(2026, 12, 21, tzinfo=UTC)  # leg day
    seeded.commit()
    u.profile.days_per_week = 4  # its Tuesday is also a leg day
    assert [d.title for d in service.rebuild_week(seeded, u, on(1)).days][:4] == [
        "Leg day at home", "Rest day", "Rest day", "Back and core day at home"]


def test_rebuild_makes_a_missing_week_and_respects_restrictions(seeded, make_user, access):
    u = make_user(goal="gain")
    assert [d.date for d in service.rebuild_week(seeded, u, on(5)).days] == [on(5), on(6)]
    access.plan = False
    with pytest.raises(ApiError):
        service.rebuild_week(seeded, u, on(5))


def test_no_week_for_a_restricted_user(seeded, make_user, access):
    access.plan = False
    u = make_user(goal="gain")
    with pytest.raises(ApiError) as e:
        service.ensure_week(seeded, u, MONDAY)
    assert (e.value.status, e.value.code) == (403, "not_available")
    assert seeded.scalar(select(func.count()).select_from(PlanWeek)) == 0


def test_a_new_restriction_hides_a_saved_plan(seeded, make_user, access):
    u = make_user(goal="gain")
    service.ensure_week(seeded, u, MONDAY)
    assert service.day(seeded, u, MONDAY).title == "Push day at home"
    access.plan = False
    assert service.day(seeded, u, MONDAY) is None
    assert service.week_summary(seeded, u, MONDAY).planned == 0


def test_day_belongs_to_the_user(seeded, make_user):
    service.ensure_week(seeded, make_user(goal="gain"), MONDAY)
    assert service.day(seeded, make_user(goal="gain"), MONDAY) is None


def test_one_small_step_after_two_full_weeks(seeded, make_user):
    u = make_user(goal="gain")
    weeks = []
    for n in range(5):
        weeks.append(service.ensure_week(seeded, u, MONDAY + n * WEEK))
        finish(seeded, weeks[-1])
    assert [w.step for w in weeks] == [0, 0, 1, 1, 2]
    assert [reps(w) for w in weeks] == [10, 10, 11, 11, 12]


def test_no_step_when_a_workout_was_missed(seeded, make_user):
    u = make_user(goal="gain")
    finish(seeded, service.ensure_week(seeded, u, MONDAY))
    second = service.ensure_week(seeded, u, MONDAY + WEEK)
    finish(seeded, second)
    second.days[0].done_at = None
    seeded.commit()
    third = service.ensure_week(seeded, u, MONDAY + 2 * WEEK)
    assert third.step == 0
    # Missed work is not added later.
    assert [(d.title, len(d.items)) for d in third.days] == [(d.title, len(d.items)) for d in second.days]


def test_a_part_week_is_not_a_full_week(seeded, make_user):
    u = make_user(goal="gain")
    finish(seeded, service.ensure_week(seeded, u, MONDAY, start=MONDAY + timedelta(days=5)))
    finish(seeded, service.ensure_week(seeded, u, MONDAY + WEEK))
    assert service.ensure_week(seeded, u, MONDAY + 2 * WEEK).step == 0


def test_missed_only_after_midnight_in_manila(seeded, make_user, at):
    d = service.ensure_week(seeded, make_user(goal="gain"), MONDAY).days[0]
    at(MONDAY, time(23, 59))
    assert service.state(d) == "today"
    at(MONDAY + timedelta(days=1), time(0, 1))
    assert service.state(d) == "missed"


def test_summary_counts_only_finished_work(seeded, make_user):
    u = make_user(goal="gain")
    w = service.ensure_week(seeded, u, MONDAY)
    assert service.week_summary(seeded, u, MONDAY) == service.WeekSummary(0, 4, 0, 0)
    w.days[0].done_at = w.days[5].done_at = datetime(2026, 12, 26, tzinfo=UTC)
    seeded.commit()
    # Push day (strength) and the 20 minute walk. The warm-up is not counted as cardio.
    assert service.week_summary(seeded, u, MONDAY) == service.WeekSummary(2, 4, 20, 1)
    assert service.week_summary(seeded, u, MONDAY + WEEK) == service.WeekSummary(0, 0, 0, 0)

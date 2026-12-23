import logging
from collections import Counter
from datetime import date
from types import SimpleNamespace as NS

import pytest
from sqlalchemy import select
from sqlalchemy.exc import OperationalError

import app.exercise
import app.health
from app.jobs import morning, night, runner, weekly
from app.models import JobRun, Report, TelegramLink, WeighIn
from app.telegram.client import Blocked, NotSent, Unknown

SUNDAY = date(2026, 12, 27)


@pytest.fixture
def user(make_user, link):
    return link(make_user(goal="gain"))


def runs(db):
    return [(r.job, r.run_date, r.status) for r in db.scalars(select(JobRun))]


def report(db, user):
    return db.scalar(select(Report).where(Report.user_id == user.id))


# Sending once


def test_morning_sends_todays_exercise_once(db, user, world, outbox, wednesday):
    morning.run(db, outbox)
    morning.run(db, outbox)
    assert outbox == [("100", ("Hello. Today's exercise is Push and core, about 25 minutes (estimate). "
                              "Go at your own pace."))]
    assert ("day", wednesday) in world.calls
    assert runs(db) == [("morning", wednesday, "sent")]


def test_the_claim_is_saved_before_sending(db, user, world, wednesday):
    seen = []
    morning.run(db, lambda *_: seen.append((db.in_transaction(), runs(db))))
    assert seen == [(False, [("morning", wednesday, "started")])]


def test_a_crash_after_sending_does_not_send_again(db, user, world, outbox, wednesday):
    outbox.error = KeyboardInterrupt()
    with pytest.raises(KeyboardInterrupt):
        morning.run(db, outbox)
    db.rollback()
    outbox.error = None
    morning.run(db, outbox)
    assert outbox == [] and runs(db) == [("morning", wednesday, "started")]


def test_unknown_result_is_not_sent_again(db, user, world, outbox, wednesday):
    outbox.error = Unknown("no clear answer")
    assert morning.run(db, outbox)["unknown"] == 1
    outbox.error = None
    morning.run(db, outbox)
    assert outbox == []


def test_a_message_that_surely_failed_can_be_sent_by_a_rerun(db, user, world, outbox, wednesday):
    outbox.error = NotSent("status 429")
    assert morning.run(db, outbox)["failed"] == 1
    assert runs(db) == [("morning", wednesday, "failed")]
    outbox.error = None
    morning.run(db, outbox)
    assert len(outbox) == 1 and runs(db) == [("morning", wednesday, "sent")]


def test_next_day_sends_again(db, user, world, outbox, at, wednesday):
    morning.run(db, outbox)
    at(2026, 12, 24, 7, 17)
    morning.run(db, outbox)
    assert len(outbox) == 2


def test_blocked_bot_unlinks(db, user, world, outbox, wednesday):
    outbox.error = Blocked("status 403")
    morning.run(db, outbox)
    assert db.get(TelegramLink, user.id) is None


# Who gets a message


def test_one_failure_does_not_stop_others_and_logs_are_private(
        db, make_user, link, world, outbox, wednesday, caplog):
    caplog.set_level(logging.DEBUG)
    people = [link(make_user(goal="gain"), str(700100 + i)) for i in range(3)]
    world.broken = {people[1].id}
    counts = morning.run(db, outbox)
    runner.log("morning", counts)
    assert sorted(chat for chat, _ in outbox) == ["700100", "700102"]
    ours = "\n".join(r.getMessage() for r in caplog.records if r.name == "app.jobs")
    assert ours == "morning: error ValueError 1, sent 2"


def test_demo_unlinked_and_no_profile_are_skipped(db, make_user, link, world, outbox, wednesday):
    link(make_user(is_demo=True, goal="gain"), "1")
    link(make_user(), "2")
    make_user(goal="gain")
    morning.run(db, outbox)
    assert outbox == [] and runs(db) == []


def test_morning_is_quiet_without_a_workout(db, user, world, outbox, wednesday):
    for day in (None, "rest", "done"):
        if day == "rest":
            world.day.kind = "rest"
        elif day == "done":
            world.day.kind, world.day.done_at = "workout", "yes"
        else:
            keep, world.day = world.day, None
        morning.run(db, outbox)
        world.day = world.day or keep
    assert outbox == []


def test_no_exercise_reminder_when_the_plan_is_off(db, user, world, outbox, wednesday):
    world.restricted[user.id] = ("plan",)
    morning.run(db, outbox)
    assert outbox == []


def test_nothing_is_claimed_without_a_bot(db, user, world, wednesday):
    morning.run(db, None)
    assert runs(db) == []


def test_night_reminds_only_people_without_food(db, user, world, outbox, at):
    at(2026, 12, 23, 20, 17)
    world.kcal = {date(2026, 12, 23): (500, 600)}
    night.run(db, outbox)
    assert outbox == []
    world.kcal = {date(2026, 12, 22): (500, 600)}
    night.run(db, outbox)
    night.run(db, outbox)
    assert outbox == [("100", ("Hello. If you would like to, you can add today's food in Evexia. "
                              "A rough estimate is fine."))]


def test_no_food_reminder_for_restricted_users(db, user, world, outbox, at):
    at(2026, 12, 23, 20, 17)
    world.restricted[user.id] = ("food_log",)
    night.run(db, outbox)
    assert outbox == []


def test_night_that_starts_late(db, user, world, outbox, at):
    at(2026, 12, 24, 0, 30)  # after midnight the day it was for is over
    night.run(db, outbox)
    assert outbox == [] and runs(db) == []
    at(2026, 12, 24, 23, 50)
    night.run(db, outbox)
    assert runs(db) == [("night", date(2026, 12, 24), "sent")]


# Weekly


@pytest.fixture
def full_week(db, user, world):
    db.add_all([WeighIn(user_id=user.id, date=date(2026, 12, d), kg=kg)
                for d, kg in [(15, 58.0), (20, 58.2), (21, 58.2), (27, 58.6), (28, 90)]])
    db.commit()
    world.kcal = {date(2026, 12, 22): (1804, 2004), date(2026, 12, 24): (1904, 2204)}


BODY = {"average_kg": 58.4, "change_kg": 0.3, "average_kcal_low": 1850, "average_kcal_high": 2100,
        "average_protein": 90, "days_logged": 2, "workouts_done": 3, "workouts_planned": 4,
        "target_changed": False, "reason": "Your weight is changing at a good pace, so your target stays the same."}


def test_weekly_reviews_then_plans_then_reports(db, user, world, outbox, at, full_week):
    at(2026, 12, 28, 0, 17)
    weekly.run(db, outbox)
    weekly.run(db, outbox)
    week = ("week", date(2026, 12, 28), None)  # planning is safe to repeat, the review is not
    assert [c for c in world.calls if c[0] in ("review", "week")] == [("review", SUNDAY), week, week]
    assert (report(db, user).monday, report(db, user).body) == (date(2026, 12, 21), BODY)
    assert outbox == [("100", ("Your week in Evexia\n\n"
                              "Your weight is changing at a good pace, so your target stays the same.\n"
                              "Average weight: 58.4 kg. The week before: 58.1 kg.\n"
                              "Food: about 1,850 to 2,100 kcal and 90 g protein a day (estimate), "
                              "from 2 logged days.\n"
                              "Exercise: 3 of 4 workouts done.\n\n"
                              "You can see more in the app."))]


def test_weekly_that_starts_on_monday_is_still_for_the_week_before(db, user, world, outbox, at, full_week):
    at(2026, 12, 28, 0, 40)
    weekly.run(db, outbox)
    assert ("review", SUNDAY) in world.calls and ("week", date(2026, 12, 28), None) in world.calls
    assert (report(db, user).monday, report(db, user).body) == (date(2026, 12, 21), BODY)
    assert runs(db) == [("weekly", SUNDAY, "sent")]


def test_weekly_rerun_on_monday_does_not_send_twice(db, user, world, outbox, at):
    at(2026, 12, 28, 0, 17)
    weekly.run(db, outbox)
    at(2026, 12, 28, 2, 17)
    weekly.run(db, outbox)
    assert len(outbox) == 1 and [c[0] for c in world.calls].count("review") == 1


def test_weekly_on_a_sunday_leaves_that_day_open(db, user, world, outbox, at):
    at(2026, 12, 27, 8)
    weekly.run(db, outbox)
    assert ("review", date(2026, 12, 20)) in world.calls
    at(2026, 12, 28, 0, 17)
    weekly.run(db, outbox)
    assert ("review", SUNDAY) in world.calls
    assert runs(db) == [("weekly", date(2026, 12, 20), "sent"), ("weekly", SUNDAY, "sent")]


def test_weekly_started_by_hand_midweek_plans_only_the_days_left(db, user, world, outbox, at):
    at(2026, 12, 30, 9)
    weekly.run(db, outbox)
    assert ("week", date(2026, 12, 28), date(2026, 12, 30)) in world.calls


def test_weekly_makes_a_report_without_telegram(db, make_user, world, at):
    person = make_user(goal="gain")
    at(2026, 12, 28, 0, 17)
    weekly.run(db, None)
    assert report(db, person).body["workouts_done"] == 3


def test_weekly_skips_demo_and_people_who_joined_later(db, make_user, world, at):
    from app import clock
    demo, new = make_user(goal="gain", is_demo=True), make_user(goal="gain")
    at(2026, 12, 28, 0, 40)
    new.created_at = clock.now()
    db.commit()
    weekly.run(db, None)
    assert report(db, demo) is None and report(db, new) is None


@pytest.mark.parametrize("off, kept", [
    (("calories", "food_log", "weight", "protein"), {"workouts_done", "workouts_planned"}),
    (("calories", "weight", "plan", "protein"), {"days_logged"}),  # pregnant, or waiting for a doctor
    (("protein",), set(BODY) - {"average_protein"}),
])
def test_weekly_leaves_out_what_access_does_not_allow(db, user, world, outbox, at, full_week, off, kept):
    world.restricted[user.id] = off
    at(2026, 12, 28, 0, 17)
    weekly.run(db, outbox)
    assert set(report(db, user).body) == kept
    text = outbox[0][1]
    assert ("kg" in text) == ("weight" not in off) and ("kcal" in text) == ("calories" not in off)
    assert ("protein" in text) == ("protein" not in off) and ("target" in text) == ("calories" not in off)
    assert (("review", SUNDAY) in world.calls) == ("calories" not in off)
    assert any(c[0] == "week" for c in world.calls) == ("plan" not in off)


def test_a_new_restriction_also_hides_old_report_parts(db, user, world, outbox, at, full_week):
    at(2026, 12, 28, 0, 17)
    weekly.run(db, None)
    world.restricted[user.id] = ("calories", "food_log", "weight", "protein")
    weekly.run(db, outbox)
    assert outbox[0][1] == ("Your week in Evexia\n\nExercise: 3 of 4 workouts done.\n\n"
                            "You can see more in the app.")


def test_an_empty_week_has_no_guilt(db, user, world, outbox, at, monkeypatch):
    monkeypatch.setattr(app.exercise.service, "week_summary", lambda *_: NS(done=0, planned=4))
    world.restricted[user.id] = ("calories",)
    at(2026, 12, 28, 0, 17)
    weekly.run(db, outbox)
    assert outbox[0][1] == "Your week in Evexia\n\nA new week is ready when you are.\n\nYou can see more in the app."


# Command line


@pytest.fixture
def waits(monkeypatch):
    seen = []
    monkeypatch.setattr(runner.time, "sleep", seen.append)
    return seen


def sleeping_database(monkeypatch, db, failures):
    """The first `failures` connections fail, like a database that is still waking up."""
    tries = []

    def session():
        tries.append(1)
        if len(tries) <= failures:
            raise OperationalError("private", {}, Exception("password"))
        return db

    monkeypatch.setattr("app.db.session", session)
    return tries


def test_main_waits_for_a_database_that_wakes_up(monkeypatch, db, waits):
    tries = sleeping_database(monkeypatch, db, 2)
    runner.main("morning", lambda *_: Counter(sent=1))
    assert len(tries) == 3 and len(waits) == 2


def test_main_gives_up_after_three_connections(monkeypatch, db, waits, caplog):
    tries = sleeping_database(monkeypatch, db, 9)
    with pytest.raises(SystemExit):
        runner.main("morning", lambda *_: Counter())
    assert len(tries) == 3 and "OperationalError" in caplog.text and "password" not in caplog.text


def test_a_database_error_inside_the_job_does_not_start_it_again(monkeypatch, db, waits):
    sleeping_database(monkeypatch, db, 0)
    calls = []

    def job(*_):
        calls.append(1)
        raise OperationalError("private", {}, Exception())

    with pytest.raises(SystemExit):
        runner.main("morning", job)
    assert len(calls) == 1 and waits == []


def test_main_hides_error_details(monkeypatch, caplog):
    caplog.set_level(logging.INFO)

    def broken():
        raise RuntimeError("postgres://user:password@host")

    monkeypatch.setattr("app.db.session", broken)
    with pytest.raises(SystemExit) as e:
        runner.main("morning", morning.run)
    assert e.value.code == 1 and "password" not in caplog.text and "RuntimeError" in caplog.text


def test_main_fails_when_someone_was_missed(monkeypatch, db):
    monkeypatch.setattr("app.db.session", lambda: db)
    runner.main("morning", lambda *_: Counter(sent=2, skipped=1))
    with pytest.raises(SystemExit):
        runner.main("morning", lambda *_: Counter(sent=2, failed=1))


def test_a_restriction_saved_during_the_review_counts(db, user, world, outbox, at, monkeypatch):
    def review(db, user, on):
        world.restricted[user.id] = ("calories", "food_log", "weight", "plan", "protein")
        return NS(changed=False, reason="private", target=None, trend_kg=None)

    monkeypatch.setattr(app.health.service, "weekly_review", review)
    at(2026, 12, 28, 0, 17)
    weekly.run(db, outbox)
    assert outbox == [] and report(db, user).body == {}
    assert not any(c[0] == "week" for c in world.calls)

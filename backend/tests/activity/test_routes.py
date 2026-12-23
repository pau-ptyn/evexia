import uuid
from datetime import UTC, date, datetime, time, timedelta

import pytest
from sqlalchemy import func, select

from app import clock
from app.activity import service
from app.auth.service import TERMS
from app.health.service import access
from app.models import ExerciseCheck, StepDay
from tests.activity.conftest import MONDAY, TODAY

WEEK = f"/api/activity/week/{MONDAY}"


def put(api, *days, **more):
    return api.put("/api/activity/steps", json={"days": [{"date": str(d), "steps": n} for d, n in days]} | more)


def check(**changes):
    return dict(client_id=str(uuid.uuid4()), exercise="squat", reps=12, seconds=45) | changes


def post(api, **changes):
    return api.post("/api/activity/checks", json=check(**changes))


def code(r):
    return r.status_code, r.json()["error"]["code"]


def count(db, model):
    return db.scalar(select(func.count()).select_from(model))


# Reading


def test_an_empty_week_has_seven_days_without_numbers(api):
    r = api.get(WEEK)
    assert r.status_code == 200
    assert r.json() == {"days": [{"date": str(MONDAY + timedelta(days=n)), "steps": None, "checks": []}
                                 for n in range(7)]}


def test_a_week_shows_its_steps_and_checks(api, at):
    put(api, (MONDAY - timedelta(days=1), 9), (MONDAY, 0), (TODAY, 4321))
    first = post(api).json()
    at(TODAY, time(13))
    second = post(api, exercise="push_up", reps=5, seconds=20).json()
    days = api.get(WEEK).json()["days"]
    assert [d["steps"] for d in days] == [0, None, 4321, None, None, None, None]
    assert [d["checks"] for d in days] == [[], [], [first, second], [], [], [], []]


@pytest.mark.parametrize("day", ["2026-12-22", "2026-12-27", "9999-12-27", "0001-01-01", "nope"])
def test_a_week_must_start_on_a_real_monday(api, day):
    assert code(api.get(f"/api/activity/week/{day}")) == (422, "invalid")


# Steps


def test_steps_keep_the_higher_number(api):
    assert put(api, (TODAY, 500)).json() == {"days": [{"date": str(TODAY), "steps": 500}]}
    assert put(api, (TODAY, 300)).json() == {"days": [{"date": str(TODAY), "steps": 500}]}
    assert put(api, (TODAY, 800)).json() == {"days": [{"date": str(TODAY), "steps": 800}]}


def test_the_same_day_twice_in_one_request_keeps_the_higher(api):
    assert put(api, (TODAY, 5), (MONDAY, 7), (TODAY, 9), (TODAY, 1)).json() == {
        "days": [{"date": str(MONDAY), "steps": 7}, {"date": str(TODAY), "steps": 9}]}


def test_eight_days_can_be_sent(api):
    assert len(put(api, *((TODAY - timedelta(days=n), n) for n in range(8))).json()["days"]) == 8


def test_days_outside_the_window_are_skipped(api, db):
    """One wrong date, from a phone with a wrong clock, must not stop the good days."""
    r = put(api, (TODAY + timedelta(days=1), 5), (TODAY, 6), (TODAY - timedelta(days=7), 7), (TODAY - timedelta(days=8), 8),
            (date(2036, 1, 1), 9))
    assert r.status_code == 200
    assert r.json() == {"days": [{"date": str(TODAY - timedelta(days=7)), "steps": 7}, {"date": str(TODAY), "steps": 6}]}
    assert count(db, StepDay) == 2


def test_only_days_outside_the_window_save_nothing(api, db):
    r = put(api, (TODAY + timedelta(days=1), 5))
    assert (r.status_code, r.json()) == (200, {"days": []})
    assert count(db, StepDay) == 0


def test_the_day_changes_at_midnight_in_manila(api, at):
    tomorrow = TODAY + timedelta(days=1)
    at(TODAY, time(23, 59))
    assert put(api, (tomorrow, 5)).json() == {"days": []}
    at(tomorrow, time(0, 1))  # still the day before in UTC
    assert put(api, (tomorrow, 5)).json() == {"days": [{"date": str(tomorrow), "steps": 5}]}
    post(api)
    assert [len(d["checks"]) for d in api.get(WEEK).json()["days"]] == [0, 0, 0, 1, 0, 0, 0]


@pytest.mark.parametrize("steps", [-1, 100_001, 1.5, "5", True, None])
def test_bad_steps(api, steps):
    assert code(put(api, (TODAY, steps))) == (422, "invalid")


@pytest.mark.parametrize("n", [0, 9])
def test_one_to_eight_days(api, n):
    assert code(put(api, *[(TODAY, 1)] * n)) == (422, "invalid")


def deleted_at(api):
    return api.get("/api/auth/me").json()["user"]["steps_deleted_at"]


def test_deleted_steps_do_not_come_back(api, db, at):
    """A phone that did not clear its numbers still says the old deletion time, or none."""
    assert deleted_at(api) is None
    put(api, (MONDAY, 7000), (TODAY, 500))
    assert api.delete("/api/activity/steps").status_code == 204
    first = deleted_at(api)
    assert first == "2026-12-23T04:00:00Z"
    assert code(put(api, (MONDAY, 7000), (TODAY, 510))) == (409, "steps_deleted")
    assert code(put(api, (TODAY, 510), deleted_at="2026-12-22T04:00:00Z")) == (409, "steps_deleted")
    assert count(db, StepDay) == 0
    # The phone cleared its numbers and began again on the same day.
    assert put(api, (TODAY, 12), deleted_at=first).json() == {"days": [{"date": str(TODAY), "steps": 12}]}

    at(TODAY, time(13))
    api.delete("/api/activity/steps")
    assert deleted_at(api) != first
    assert code(put(api, (TODAY, 12), deleted_at=first)) == (409, "steps_deleted")


def test_the_deletion_time_is_exact(api, monkeypatch):
    monkeypatch.setattr(clock, "now", lambda: datetime(2026, 12, 23, 4, 0, 0, 123457, UTC))
    api.delete("/api/activity/steps")
    assert put(api, (TODAY, 12), deleted_at=deleted_at(api)).status_code == 200


def test_deleting_steps_is_only_about_one_person(sign_in, make_user):
    ana, ben = make_user(goal="gain"), make_user(goal="gain")
    sign_in(ana).delete("/api/activity/steps")
    api = sign_in(ben)
    assert deleted_at(api) is None
    assert put(api, (TODAY, 5)).status_code == 200


@pytest.mark.parametrize("value", ["yesterday", "2026-12-23T04:00:00"])
def test_a_bad_deletion_time(api, value):
    assert code(put(api, (TODAY, 5), deleted_at=value)) == (422, "invalid")


# Checks


def test_a_check_is_saved_for_today(api, db):
    r = post(api)
    assert r.status_code == 201
    body = r.json()
    assert body == {"id": body["id"], "exercise": "squat", "reps": 12, "seconds": 45, "at": "2026-12-23T04:00:00Z"}
    assert db.scalar(select(ExerciseCheck.date)) == TODAY


def test_the_same_client_id_gives_the_same_row(api, db, at):
    body = check()
    first = api.post("/api/activity/checks", json=body)
    at(TODAY + timedelta(days=1))  # sent again the next day
    again = api.post("/api/activity/checks", json=body | {"reps": 99})
    assert again.status_code == 201 and again.json() == first.json()
    assert count(db, ExerciseCheck) == 1


@pytest.mark.parametrize("bad", [dict(reps=0), dict(reps=501), dict(seconds=0), dict(seconds=3601), dict(reps=1.5),
                                 dict(exercise="sit_up"), dict(client_id="x"),
                                 dict(exercise="plank"), dict(reps=None)])
def test_bad_checks(api, bad):
    assert code(post(api, **bad)) == (422, "invalid")


@pytest.mark.parametrize("exercise", ["plank", "side_plank"])
def test_a_plank_has_a_time_and_no_reps(api, exercise):
    r = post(api, exercise=exercise, reps=None, seconds=30)
    assert r.status_code == 201
    assert (r.json()["reps"], r.json()["seconds"]) == (None, 30)
    assert api.get(WEEK).json()["days"][2]["checks"] == [r.json()]


def test_checks_have_a_daily_limit(api, at, monkeypatch):
    monkeypatch.setattr(service, "CHECKS_PER_DAY", 2)
    body = check()
    first = api.post("/api/activity/checks", json=body).json()
    post(api)
    assert code(post(api)) == (429, "check_limit")
    assert api.post("/api/activity/checks", json=body).json() == first  # already saved, so not a new one
    at(TODAY + timedelta(days=1))
    assert post(api).status_code == 201


def test_delete_a_check(api, db):
    url = f"/api/activity/checks/{post(api).json()['id']}"
    assert api.delete(url).status_code == 204
    assert count(db, ExerciseCheck) == 0
    assert code(api.delete(url)) == (404, "check_not_found")


# Who may use it


def test_users_never_see_each_others_rows(sign_in, make_user, db):
    ana, ben = make_user(goal="gain"), make_user(goal="gain")
    body = check()
    api = sign_in(ana)
    put(api, (TODAY, 900))
    mine = api.post("/api/activity/checks", json=body).json()

    sign_in(ben)
    assert all(d["steps"] is None and not d["checks"] for d in api.get(WEEK).json()["days"])
    assert code(api.delete(f"/api/activity/checks/{mine['id']}")) == (404, "check_not_found")
    assert put(api, (TODAY, 100)).json()["days"][0]["steps"] == 100
    other = api.post("/api/activity/checks", json=body | {"reps": 3}).json()
    assert other["id"] != mine["id"] and other["reps"] == 3

    sign_in(ana)
    assert api.get(WEEK).json()["days"][2] == {"date": str(TODAY), "steps": 900, "checks": [mine]}


def calls(api):
    return [api.get(WEEK), put(api, (TODAY, 5)), post(api)]


def test_signed_out(client):
    assert {code(r) for r in calls(client)} == {(401, "not_signed_in")}
    assert code(client.delete("/api/activity/steps")) == (401, "not_signed_in")


def test_the_sample_account_can_only_read(sign_in, make_user, db):
    demo = sign_in(make_user(goal="gain", is_demo=True))
    read, *writes = calls(demo)
    assert read.status_code == 200
    assert {code(r) for r in writes} == {(403, "demo_read_only")}
    for path in ("steps", f"checks/{uuid.uuid4()}"):
        assert code(demo.delete(f"/api/activity/{path}")) == (403, "demo_read_only")
    assert count(db, StepDay) == count(db, ExerciseCheck) == 0


@pytest.mark.parametrize("profile", [
    {}, dict(eating_disorder=True), dict(start_kg=45), dict(pregnant_or_breastfeeding=True),  # 45 kg is BMI 15.6
    dict(other_condition=True), dict(birth_date=date(2010, 1, 1)), dict(eating_disorder=True, start_kg=45),
])
def test_not_available(sign_in, make_user, db, profile):
    assert {code(r) for r in calls(sign_in(make_user(**profile)))} == {(403, "not_available")}
    assert count(db, StepDay) == count(db, ExerciseCheck) == 0


def test_access_is_the_plan_without_an_eating_disorder(make_user):
    allowed = access(make_user(goal="gain").profile)
    assert allowed.plan and allowed.activity
    allowed = access(make_user(eating_disorder=True).profile)
    assert allowed.plan and not allowed.activity


def test_a_new_restriction_hides_saved_numbers(api, me, db):
    put(api, (TODAY, 5))
    me.profile.eating_disorder = True
    db.commit()
    assert code(api.get(WEEK)) == (403, "not_available")


# Terms and deleting


@pytest.mark.parametrize("terms", [None, "2026-12-23"])
def test_new_numbers_need_the_new_terms(sign_in, make_user, db, terms):
    api = sign_in(make_user(goal="gain", terms=terms))
    assert api.get(WEEK).status_code == 200
    assert {code(r) for r in (put(api, (TODAY, 5)), post(api))} == {(403, "terms_needed")}
    assert count(db, StepDay) == count(db, ExerciseCheck) == 0
    api.post("/api/auth/terms", json={"terms": TERMS})
    assert put(api, (TODAY, 5)).status_code == 200


def test_old_numbers_can_be_deleted_after_a_new_health_answer(sign_in, make_user, db):
    me, other = make_user(goal="gain"), make_user(goal="gain")
    put(sign_in(other), (TODAY, 9))
    api = sign_in(me)
    put(api, (TODAY, 5), (MONDAY, 7))
    saved = post(api).json()["id"]
    me.profile.eating_disorder = True
    db.commit()
    assert code(api.get(WEEK)) == (403, "not_available")
    assert api.delete("/api/activity/steps").status_code == 204
    assert api.delete(f"/api/activity/checks/{saved}").status_code == 204
    assert (count(db, StepDay), count(db, ExerciseCheck)) == (1, 0)

from datetime import timedelta

import pytest
from sqlalchemy import func, select

from app.exercise import service
from app.models import PlanWeek, Report

from .conftest import MONDAY


def on(n):
    return MONDAY + timedelta(days=n)


@pytest.fixture
def user(seeded, make_user):
    u = make_user(goal="gain")
    service.ensure_week(seeded, u, MONDAY)
    return u


@pytest.fixture
def api(sign_in, user):
    return sign_in(user)


def code(r):
    return r.status_code, r.json()["error"]["code"]


def states(client, month="2026-12"):
    return {d["date"]: d["state"] for d in client.get(f"/api/calendar?month={month}").json()["days"]}


def test_must_be_signed_in(client):
    assert client.post(f"/api/plan/{MONDAY}/done", json={"done": True}).status_code == 401


def test_calendar_states(api, at):
    api.post(f"/api/plan/{MONDAY}/done", json={"done": True})
    at(on(3))
    s = states(api)
    assert len(s) == 31
    assert s["2026-12-20"] is None  # before the first plan
    assert [s[str(on(n))] for n in range(7)] == ["done", "missed", "rest", "today", "rest", "upcoming", "rest"]
    assert [s[str(on(n))] for n in range(7, 10)] == ["expected", "expected", "rest"]


def test_expected_days_show_the_usual_pattern_without_items(api):
    days = {d["date"]: d for d in api.get("/api/calendar?month=2027-01").json()["days"]}
    assert days["2027-01-04"] == {"date": "2027-01-04", "state": "expected", "title": "Push day at home",
                                  "minutes": 25, "pose": "push", "items": []}
    assert days["2027-01-10"]["state"] == "rest"


def test_missing_current_week_shows_expected_and_creates_nothing(seeded, make_user, sign_in, at):
    at(on(1))
    api = sign_in(make_user(goal="gain", is_demo=True))
    s = states(api)
    assert (s[str(on(0))], s[str(on(1))], s[str(on(2))]) == (None, "expected", "rest")
    assert api.get(f"/api/plan/{on(1)}").json() == {"day": None}
    assert api.get("/api/progress").json()["week"]["planned"] == 0
    assert seeded.scalar(select(func.count()).select_from(PlanWeek)) == 0


def test_restricted_user(api, access):
    access.plan = False
    days = api.get("/api/calendar?month=2026-12").json()["days"]
    assert len(days) == 31
    assert all(d["state"] is None and d["title"] == "" and d["items"] == [] for d in days)
    assert code(api.get(f"/api/plan/{MONDAY}")) == (403, "not_available")
    assert code(api.post(f"/api/plan/{MONDAY}/done", json={"done": True})) == (403, "not_available")
    assert code(api.post(f"/api/plan/{MONDAY}/move", json={"to": str(on(2))})) == (403, "not_available")


@pytest.mark.parametrize("month", ["2026-13", "0000-01", "december", ""])
def test_bad_month(api, month):
    assert code(api.get(f"/api/calendar?month={month}")) == (422, "invalid")


def test_one_day(api):
    d = api.get(f"/api/plan/{MONDAY}").json()["day"]
    assert (d["state"], d["title"], d["minutes"], d["pose"]) == ("today", "Push day at home", 25, "push")
    assert d["items"][1]["name"] == "Incline push-up"
    assert set(d["items"][1]) == {"exercise", "name", "sets", "reps", "seconds", "minutes", "pose", "steps"}


def test_done_twice_then_undo(api, at):
    for _ in range(2):
        r = api.post(f"/api/plan/{MONDAY}/done", json={"done": True})
        assert (r.status_code, r.json()["day"]["state"]) == (200, "done")
    assert api.post(f"/api/plan/{MONDAY}/done", json={"done": False}).json()["day"]["state"] == "today"
    api.post(f"/api/plan/{MONDAY}/done", json={"done": True})
    at(on(1))
    assert code(api.post(f"/api/plan/{MONDAY}/done", json={"done": False})) == (409, "not_today")


def test_only_todays_workout_can_be_done(api, at):
    assert code(api.post(f"/api/plan/{on(1)}/done", json={"done": True})) == (409, "not_today")
    at(on(2))
    assert code(api.post(f"/api/plan/{on(2)}/done", json={"done": True})) == (409, "rest_day")
    assert code(api.post("/api/plan/2027-03-01/done", json={"done": True})) == (404, "no_plan")


def test_move_to_a_rest_day(api):
    r = api.post(f"/api/plan/{MONDAY}/move", json={"to": str(on(2))})
    assert r.status_code == 200
    days = r.json()["days"]
    assert [d["date"] for d in days] == [str(on(n)) for n in range(7)]
    assert (days[0]["state"], days[2]["title"], len(days[2]["items"])) == ("rest", "Push day at home", 5)
    assert sum(d["state"] != "rest" for d in days) == 4


def test_moves_that_are_not_allowed(api, at):
    def move(a, b):
        return code(api.post(f"/api/plan/{a}/move", json={"to": str(b)}))

    assert move(MONDAY, on(9)) == (409, "other_week")
    assert move(MONDAY, on(1)) == (409, "not_a_rest_day")
    assert move(on(2), on(4)) == (409, "rest_day")
    api.post(f"/api/plan/{MONDAY}/done", json={"done": True})
    assert move(MONDAY, on(2)) == (409, "already_done")
    at(on(3))
    assert move(on(1), on(4)) == (409, "day_passed")  # missed work is not added later
    assert move(on(3), on(2)) == (409, "day_passed")


def test_other_users_and_demo_cannot_change_a_plan(api, sign_in, make_user, user, seeded):
    sign_in(make_user(goal="gain"))
    assert code(api.post(f"/api/plan/{MONDAY}/done", json={"done": True})) == (404, "no_plan")
    user.is_demo = True
    sign_in(user)
    assert api.get(f"/api/plan/{MONDAY}").json()["day"]["state"] == "today"
    assert code(api.post(f"/api/plan/{MONDAY}/done", json={"done": True})) == (403, "demo_read_only")


def test_progress(api, seeded, user, make_user):
    other = make_user()
    seeded.add_all([Report(user_id=user.id, monday=on(-14), body={"workouts_done": 1}),
                    Report(user_id=user.id, monday=on(-7), body={"workouts_done": 2}),
                    Report(user_id=other.id, monday=on(-7), body={"workouts_done": 3})])
    seeded.commit()
    api.post(f"/api/plan/{MONDAY}/done", json={"done": True})
    assert api.get("/api/progress").json() == {
        "week": {"done": 1, "planned": 4, "cardio_minutes": 0, "strength_days": 1},
        "reports": [{"monday": str(on(-7)), "body": {"workouts_done": 2}},
                    {"monday": str(on(-14)), "body": {"workouts_done": 1}}]}


def test_old_reports_follow_the_current_access(api, seeded, user, access):
    body = {"average_kg": 58.2, "change_kg": 0.2, "days_logged": 5, "average_protein": 80,
            "workouts_done": 3, "workouts_planned": 4, "target_changed": False, "reason": "On track."}
    seeded.add(Report(user_id=user.id, monday=on(-7), body=body))
    seeded.commit()

    def shown():
        [report] = api.get("/api/progress").json()["reports"]
        return report["body"]

    assert shown() == body
    access.protein = False  # kidney disease reported later
    assert shown() == {k: v for k, v in body.items() if k != "average_protein"}
    access.weight = access.food_log = access.calories = False  # eating disorder reported later
    assert shown() == {"workouts_done": 3, "workouts_planned": 4}


def test_full_body_days_are_never_next_to_each_other(api, db, user, seeded, at):
    user.profile.days_per_week = 3
    user.profile.goal = "gain"
    db.commit()
    from app.exercise import service

    service.rebuild_week(db, user, MONDAY)
    db.commit()
    # Full body on Monday and Friday
    r = api.post(f"/api/plan/{MONDAY}/move", json={"to": str(on(3))})
    assert code(r) == (409, "needs_rest")
    assert api.post(f"/api/plan/{MONDAY}/move", json={"to": str(on(1))}).status_code == 200

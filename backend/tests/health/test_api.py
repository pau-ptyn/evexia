import sys
import uuid
from datetime import UTC, date, datetime, timedelta

import pytest
from sqlalchemy import select

from app import clock
from app.health import service
from app.models import PlanDay, PlanWeek, RewardRequest, Target, WeighIn


@pytest.fixture
def me(make_user):
    return make_user()


@pytest.fixture
def api(sign_in, me):
    return sign_in(me)


def put(api, body):
    return api.put("/api/profile", json=body)


def code(r):
    return r.json()["error"]["code"]


def add_plan(db, user, today, done=()):
    monday = today - timedelta(days=today.weekday())
    for m in (monday, monday + timedelta(days=7)):
        w = PlanWeek(user_id=user.id, monday=m)
        w.days = [PlanDay(date=m + timedelta(days=i), kind="workout", title="x", pose="push",
                          done_at=datetime.now(UTC) if m + timedelta(days=i) in done else None) for i in range(7)]
        db.add(w)
    db.commit()


def plan_dates(db, user):
    return list(db.scalars(select(PlanDay.date).join(PlanWeek).where(PlanWeek.user_id == user.id)
                           .order_by(PlanDay.date)))


# Saving a profile


def test_first_save_makes_weigh_in_target_and_week(api, me, answers, weeks_made, today):
    r = put(api, answers())
    assert r.status_code == 200
    body = r.json()
    # BMI 60/2.56 = 23.4, so the cut is 300: 1997.95 - 300 = 1697.95. Protein 60 x 1.6 = 96.
    assert {k: body["target"][k] for k in ("mode", "kcal", "kcal_low", "kcal_high", "maintenance_kcal", "protein_g")} \
        == dict(mode="lose", kcal=1698, kcal_low=1598, kcal_high=1798, maintenance_kcal=1998, protein_g=96)
    assert body["target"]["starts_on"] == "2026-12-06"
    assert body["access"] == dict(calories=True, food_log=True, weight=True, plan=True, protein=True,
                                  activity=True)
    assert body["profile"] == answers()
    assert api.get("/api/profile").json() == body
    assert api.get("/api/target").json() == {k: body[k] for k in ("target", "access", "message")}
    assert api.get("/api/weigh-ins").json()["items"] == [{"date": "2026-12-06", "kg": 60}]
    next_monday = date(2026, 12, 7)  # today is a Sunday, so next week is planned too
    assert weeks_made == [(me.id, date(2026, 11, 30), today), (me.id, next_monday, next_monday)]


def test_no_profile_yet(api):
    body = api.get("/api/profile").json()
    assert body["profile"] is None and body["target"] is None and body["message"]
    assert not any(body["access"].values())


@pytest.mark.parametrize("changes, wanted", [
    (dict(goal_kg=61), "goal_direction"),
    (dict(goal_kg=47), "underweight"),
    (dict(goal="gain", goal_kg=77), "goal_too_high"),
    (dict(birth_date="2008-12-07"), "under_18"),
    (dict(days_per_week=7), "invalid"),
    (dict(current_kg=5), "invalid"),
])
def test_rejected_profiles_change_nothing(api, me, db, answers, changes, wanted):
    r = put(api, answers(**changes))
    assert (r.status_code, code(r)) == (422, wanted)
    assert service.get_profile(db, me) is None
    assert not db.scalars(select(WeighIn).where(WeighIn.user_id == me.id)).all()


def test_eighteen_today_is_allowed(api, answers):
    assert put(api, answers(birth_date="2008-12-06")).status_code == 200


def test_a_missing_health_answer_is_not_read_as_no(api, answers):
    body = answers()
    del body["eating_disorder"]
    assert put(api, body).status_code == 422


def test_gain_goal_at_bmi_25_is_allowed_with_a_warning(api, answers):
    r = put(api, answers(goal="gain", goal_kg=64))
    assert r.status_code == 200
    assert "overweight" in r.json()["message"]


def test_demo_user_cannot_save(make_user, sign_in, answers):
    r = put(sign_in(make_user(is_demo=True)), answers())
    assert (r.status_code, code(r)) == (403, "demo_read_only")


# Safety rows


NONE = dict(calories=False, food_log=False, weight=False, plan=False, protein=False, activity=False)


@pytest.mark.parametrize("changes, allowed", [
    (dict(eating_disorder=True), {"plan"}),
    (dict(pregnant_or_breastfeeding=True), {"food_log"}),
    (dict(other_condition=True), {"food_log"}),
    (dict(kidney_disease=True), {"food_log"}),
    (dict(other_condition=True, doctor_ok=True), {"calories", "food_log", "weight", "plan", "protein", "activity"}),
    (dict(kidney_disease=True, doctor_ok=True), {"calories", "food_log", "weight", "plan", "activity"}),
    # A doctor's yes to a condition does not lift the other rules
    (dict(eating_disorder=True, doctor_ok=True), {"plan"}),
    (dict(pregnant_or_breastfeeding=True, doctor_ok=True), {"food_log"}),
    # With two rules, only what both allow
    (dict(eating_disorder=True, pregnant_or_breastfeeding=True), set()),
    (dict(eating_disorder=True, other_condition=True), set()),
])
def test_a_new_restriction_applies_at_once(api, me, db, answers, weeks_made, today, changes, allowed):
    put(api, answers())
    add_plan(db, me, today)
    weeks_made.clear()
    body = put(api, answers(**changes)).json()

    assert body["access"] == NONE | dict.fromkeys(allowed, True)
    assert (body["target"] is not None) == ("calories" in allowed)
    assert (service.current_target(db, me, today) is not None) == ("calories" in allowed)
    if "calories" not in allowed:
        assert body["message"]
        assert all(db.scalars(select(Target.ended).where(Target.user_id == me.id)))
    if "plan" in allowed:
        assert len(plan_dates(db, me)) == 14 and len(weeks_made) == 2
    else:
        assert max(plan_dates(db, me)) < today and not weeks_made
    assert api.get("/api/weigh-ins").status_code == (200 if "weight" in allowed else 403)


def test_kidney_disease_hides_protein(api, answers):
    put(api, answers())
    body = put(api, answers(kidney_disease=True, doctor_ok=True)).json()
    assert body["target"]["kcal"] == 1698 and body["target"]["protein_g"] is None


def test_finished_and_past_days_are_kept(api, me, db, answers, set_day):
    wednesday = set_day(date(2026, 12, 9))
    add_plan(db, me, wednesday, done=[wednesday])
    put(api, answers(pregnant_or_breastfeeding=True))
    assert plan_dates(db, me) == [date(2026, 12, d) for d in (7, 8, 9)]
    assert len(db.scalars(select(PlanWeek).where(PlanWeek.user_id == me.id)).all()) == 1


def test_other_users_are_not_touched(api, me, db, make_user, answers, today):
    other = make_user(goal="gain")
    add_plan(db, other, today)
    db.add(Target(user_id=other.id, starts_on=today, mode="gain", kcal=1, kcal_low=1, kcal_high=1,
                  maintenance_kcal=1, reason="x"))
    db.commit()
    put(api, answers(pregnant_or_breastfeeding=True))
    assert len(plan_dates(db, other)) == 14
    assert service.current_target(db, other, today)


def test_a_restriction_is_saved_even_when_the_goal_is_not_allowed(api, answers):
    put(api, answers())
    r = put(api, answers(eating_disorder=True, goal_kg=40))
    assert r.status_code == 200 and r.json()["target"] is None


def test_a_restriction_is_saved_even_when_planning_fails(api, me, db, answers, monkeypatch, today):
    put(api, answers())

    def fail(*_, **__):
        raise RuntimeError

    monkeypatch.setattr(sys.modules["app.exercise.service"], "ensure_week", fail)
    with pytest.raises(RuntimeError):
        put(api, answers(eating_disorder=True))
    db.rollback()
    assert service.current_target(db, me, today) is None


def test_restricted_users_get_no_weigh_in_from_the_form(api, me, db, answers):
    put(api, answers(eating_disorder=True))
    assert not db.scalars(select(WeighIn).where(WeighIn.user_id == me.id)).all()


def test_an_existing_user_who_says_they_are_under_18_loses_access(api, me, db, answers, today):
    put(api, answers())
    add_plan(db, me, today)
    assert code(put(api, answers(birth_date="2010-01-01"))) == "under_18"
    body = api.get("/api/profile").json()
    assert body["target"] is None and body["access"] == NONE
    assert max(plan_dates(db, me)) < today
    # A mistyped date can be corrected
    assert put(api, answers()).json()["target"]["kcal"] == 1698


# Editing later


def test_an_unrelated_edit_keeps_the_target_and_adds_no_weigh_in(api, answers, set_day):
    put(api, answers())
    set_day(date(2026, 12, 9))
    body = put(api, answers(place="gym")).json()
    assert body["target"]["starts_on"] == "2026-12-06" and body["profile"]["place"] == "gym"
    assert len(api.get("/api/weigh-ins").json()["items"]) == 1


def test_a_new_goal_makes_a_new_target(api, answers, set_day):
    put(api, answers())
    set_day(date(2026, 12, 9))
    t = put(api, answers(goal="gain", goal_kg=62)).json()["target"]
    assert (t["mode"], t["kcal"], t["starts_on"]) == ("gain", 2298, "2026-12-09")  # 1997.95 + 300


def test_saving_twice_on_one_day_keeps_one_target(api, me, db, answers):
    put(api, answers())
    put(api, answers(activity="sitting"))
    assert len(db.scalars(select(Target).where(Target.user_id == me.id)).all()) == 1


def test_profile_shows_the_latest_weight(api, answers, set_day):
    put(api, answers())
    set_day(date(2026, 12, 9))
    api.post("/api/weigh-ins", json={"date": "2026-12-09", "kg": 59})
    assert api.get("/api/profile").json()["profile"]["current_kg"] == 59


def test_no_loss_plan_suggests_a_professional(api, answers):
    # 1183.35 a day is already below 1200, see test_rules
    r = put(api, answers(current_kg=45, goal_kg=42, height_cm=145, birth_date="1956-01-01", activity="sitting"))
    t = r.json()["target"]
    assert t["mode"] == "maintain" and t["maintenance_kcal"] == 1183
    assert "doctor" in t["reason"]


# Weigh-ins


def test_same_date_replaces_and_weeks_are_averaged(api, answers):
    put(api, answers())
    for d, kg in (("2026-11-29", 61), ("2026-12-01", 60.4), ("2026-12-06", 60.2)):
        r = api.post("/api/weigh-ins", json={"date": d, "kg": kg})
    assert [i["kg"] for i in r.json()["items"]] == [61, 60.4, 60.2]
    # Week of 30 November: (60.4 + 60.2) / 2
    assert r.json()["weekly"] == [{"monday": "2026-11-23", "average_kg": 61, "count": 1},
                                  {"monday": "2026-11-30", "average_kg": 60.3, "count": 2}]


def test_future_weigh_in_is_rejected(api, answers):
    put(api, answers())
    r = api.post("/api/weigh-ins", json={"date": "2026-12-07", "kg": 60})
    assert (r.status_code, code(r)) == (422, "future_date")


def test_just_after_midnight_in_manila_is_today(api, answers, monkeypatch):
    put(api, answers())
    monkeypatch.setattr("app.clock.now", lambda: datetime(2026, 12, 6, 16, 30, tzinfo=UTC))
    assert api.post("/api/weigh-ins", json={"date": "2026-12-07", "kg": 60}).status_code == 200


@pytest.mark.parametrize("changes", [dict(eating_disorder=True), dict(pregnant_or_breastfeeding=True)])
def test_weigh_ins_not_available(api, answers, changes):
    put(api, answers(**changes))
    for r in (api.get("/api/weigh-ins"), api.post("/api/weigh-ins", json={"date": "2026-12-06", "kg": 60})):
        assert (r.status_code, code(r)) == (403, "not_available")


def test_weigh_ins_are_private(api, answers, make_user, sign_in):
    put(api, answers())
    other = sign_in(make_user(goal="gain"))
    assert other.get("/api/weigh-ins").json()["items"] == []


def test_becoming_underweight_stops_weight_loss_at_once(api, answers):
    put(api, answers())
    api.post("/api/weigh-ins", json={"date": "2026-12-01", "kg": 47, "confirmed": True})  # old, so not the current weight
    assert api.get("/api/target").json()["target"]["mode"] == "lose"
    api.post("/api/weigh-ins", json={"date": "2026-12-06", "kg": 47.3, "confirmed": True})  # BMI 47.3/2.56 = 18.48
    t = api.get("/api/target").json()["target"]
    # (473+1000-150-161) x 1.55 = 1801.1
    assert (t["mode"], t["kcal"]) == ("maintain", 1801)
    assert "doctor" in t["reason"]
    # The form now holds "maintain", and saving it again must work
    profile = api.get("/api/profile").json()["profile"]
    assert put(api, profile).status_code == 200


# Found in the final review


def test_other_answers_can_be_saved_after_reaching_the_goal(api, answers):
    put(api, answers())
    api.post("/api/weigh-ins", json={"date": "2026-12-06", "kg": 54.8})  # below the 55 kg goal
    r = put(api, answers(current_kg=54.8, place="gym"))
    assert r.status_code == 200 and r.json()["profile"]["place"] == "gym"
    r = put(api, answers(current_kg=54.8, kidney_disease=True, doctor_ok=True))
    assert r.status_code == 200 and r.json()["target"]["protein_g"] is None


def test_health_answers_are_saved_when_the_old_goal_no_longer_fits(api, answers):
    """The goal was never checked while the person waited for a doctor."""
    waiting = answers(goal="lose", current_kg=60, goal_kg=70, other_condition=True)
    assert put(api, waiting).status_code == 200
    r = put(api, waiting | {"doctor_ok": True})
    assert r.status_code == 200
    assert (r.json()["profile"]["goal"], r.json()["target"]["mode"]) == ("maintain", "maintain")


def test_a_mistyped_weight_must_be_confirmed(api, answers):
    put(api, answers())
    body = {"date": "2026-12-06", "kg": 26}
    r = api.post("/api/weigh-ins", json=body)
    assert (r.status_code, code(r)) == (409, "check_weight")
    assert api.get("/api/weigh-ins").json()["items"] == [{"date": "2026-12-06", "kg": 60}]
    assert api.post("/api/weigh-ins", json=body | {"confirmed": True}).status_code == 200


def test_correcting_a_weight_brings_the_goal_back(api, answers):
    put(api, answers())
    api.post("/api/weigh-ins", json={"date": "2026-12-06", "kg": 26, "confirmed": True})
    assert api.get("/api/profile").json()["profile"]["goal"] == "maintain"
    api.post("/api/weigh-ins", json={"date": "2026-12-06", "kg": 59.5, "confirmed": True})
    page = api.get("/api/profile").json()
    assert (page["profile"]["goal"], page["target"]["mode"]) == ("lose", "lose")
    assert "underweight" not in page["target"]["reason"]


def test_a_new_day_does_not_bring_the_goal_back(api, answers, set_day):
    put(api, answers())
    api.post("/api/weigh-ins", json={"date": "2026-12-06", "kg": 46, "confirmed": True})  # BMI 18
    set_day(date(2026, 12, 8))
    api.post("/api/weigh-ins", json={"date": "2026-12-08", "kg": 48, "confirmed": True})
    assert api.get("/api/profile").json()["profile"]["goal"] == "maintain"


# Very low weight


@pytest.mark.parametrize("changes, note", [
    (dict(goal="gain", current_kg=42, goal_kg=44), True),  # still under BMI 18.5 at the goal, which is allowed
    (dict(goal="maintain", current_kg=42, goal_kg=42), True),
    (dict(goal="gain", current_kg=47.4, goal_kg=50), False),
])
def test_underweight_gets_a_target_and_a_doctor_note(api, answers, changes, note):
    body = put(api, answers(**changes)).json()
    assert body["target"] and ("doctor" in (body["message"] or "")) == note


def test_a_very_low_weight_gets_no_target_or_plan(api, answers, weeks_made):
    body = put(api, answers(goal="gain", current_kg=40, goal_kg=50)).json()  # BMI 15.6
    assert body["access"] == NONE | dict(food_log=True, weight=True)
    assert body["target"] is None and "doctor" in body["message"] and not weeks_made


def test_a_doctors_yes_does_not_lift_a_very_low_weight(api, answers):
    body = put(api, answers(goal="gain", current_kg=40, goal_kg=50, other_condition=True, doctor_ok=True)).json()
    assert body["target"] is None


def test_losing_from_a_very_low_weight_is_still_refused(api, answers):
    r = put(api, answers(current_kg=40, goal_kg=38))
    assert (r.status_code, code(r)) == (422, "underweight")


def test_the_target_and_plan_follow_the_weight(api, me, db, answers, weeks_made, set_day):
    put(api, answers(goal="gain", current_kg=42, goal_kg=50))
    monday = set_day(date(2026, 12, 7))
    add_plan(db, me, monday)
    weeks_made.clear()
    api.post("/api/weigh-ins", json={"date": "2026-12-07", "kg": 40.5})  # BMI 15.8
    assert api.get("/api/target").json()["target"] is None
    assert not plan_dates(db, me)
    set_day(date(2026, 12, 8))
    api.post("/api/weigh-ins", json={"date": "2026-12-08", "kg": 41.5})
    body = api.get("/api/target").json()
    assert body["target"]["mode"] == "gain" and body["access"]["plan"]
    assert weeks_made == [(me.id, monday, date(2026, 12, 8))]


def test_a_very_low_weight_does_not_change_the_plan_after_an_eating_disorder(api, answers):
    body = put(api, answers(eating_disorder=True, current_kg=40)).json()
    assert body["access"] == NONE | dict(plan=True)
    assert "eating" in body["message"]


# Honest words


def test_the_lowest_calories_are_not_called_steady(api, answers):
    # (420+906.25-425-161) x 1.4 = 1036, so 1200 is 164 more
    tiny = answers(goal="maintain", current_kg=42, goal_kg=42, height_cm=145, birth_date="1941-01-01", activity="sitting")
    t = put(api, tiny).json()["target"]
    assert t["kcal"] == 1200 and "steady" not in t["reason"]
    assert f"{1200 - t['maintenance_kcal']} kcal" in t["reason"] and "1,200" in t["reason"]


@pytest.mark.parametrize("changes", [dict(eating_disorder=True), dict(birth_date="2015-01-01")])
def test_losing_points_also_removes_an_open_reward_request(api, me, db, answers, changes):
    put(api, answers())
    asked = RewardRequest(user_id=me.id, client_id=uuid.uuid4(), pesos=50, points=500, status="asked",
                          asked_at=clock.now(), proof={}, qr=b"jpeg")
    db.add(asked)
    db.commit()
    put(api, answers())
    db.refresh(asked)
    assert asked.status == "asked"
    put(api, answers() | changes)
    db.refresh(asked)
    assert (asked.status, asked.qr) == ("cancelled", None)

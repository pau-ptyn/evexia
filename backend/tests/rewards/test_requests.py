import io
import tempfile
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, time, timedelta
from threading import Barrier

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import clock
from app.ai import photo
from app.auth.service import export
from app.config import settings
from app.errors import ApiError
from app.models import RewardRequest, StepDay, User
from app.rewards import mail, service

URL = "/api/rewards/requests"
FIRST_MONDAY = date(2025, 1, 6)


def picture():
    out = io.BytesIO()
    Image.new("RGB", (400, 300), "white").save(out, "JPEG")
    return out.getvalue()


def walk(s, user, points):
    """Points from steps only: 8 a day, 56 a week."""
    on = FIRST_MONDAY
    while points > 0:
        s.add(StepDay(user_id=user.id, date=on, steps=min(points, 8) * 1000))
        points, on = points - 8, on + timedelta(days=1)
    s.commit()


def ask(api, data=None, **form):
    form = {"pesos": "50", "client_id": str(uuid.uuid4())} | form
    return api.post(URL, files={"photo": ("a.jpg", data or picture(), "image/jpeg")}, data=form)


def code(r):
    return r.status_code, r.json()["error"]["code"]


def row(user, status="paid", pesos=50, **more):
    fields = dict(user_id=user.id, client_id=uuid.uuid4(), pesos=pesos, points=service.REWARDS[pesos], status=status,
                  asked_at=clock.now(), decided_at=None if status == "asked" else clock.now(), proof={})
    return RewardRequest(**fields | more)


@pytest.fixture(autouse=True)
def owner_email(monkeypatch):
    monkeypatch.setattr(settings(), "owner_email", "owner@example.test")
    monkeypatch.setattr(settings(), "rewards_month_pesos", 200)


@pytest.fixture(autouse=True)
def sent(monkeypatch, db):
    """Emails that would go out, and what the database held at that moment."""
    calls = []

    def send(request, email):
        calls.append((request.id, email))
        return True

    monkeypatch.setattr(mail, "send_request", send)
    monkeypatch.setattr("app.db.session", lambda: Session(
        db.connection(), join_transaction_mode="create_savepoint", expire_on_commit=False))
    return calls


# Asking


def test_asking_saves_a_clean_picture_and_the_proof(api, db, me, sent):
    walk(db, me, 600)
    r = ask(api)
    assert r.status_code == 201
    out = r.json()["request"]
    assert out == {"id": out["id"], "pesos": 50, "points": 500, "status": "asked", "note": None, "decided_at": None,
                   "asked_at": "2026-12-23T04:00:00Z"}
    saved = db.scalar(select(RewardRequest))
    assert saved.qr.startswith(b"\xff\xd8")
    assert (saved.proof["earned"], saved.proof["spent_before"]) == (600, 0)
    days = saved.proof["days"]
    assert len(days) == 28 and days == sorted(days, key=lambda d: d["date"], reverse=True)
    assert set(days[0]) == {"date", "steps", "squats", "push_ups", "plank_seconds", "points"}
    db.refresh(saved)
    assert sent == [(saved.id, me.email)] and saved.emailed_at == clock.now()


def test_the_overview_changes_after_asking(api, db, me):
    walk(db, me, 1100)
    body = api.get("/api/rewards").json()
    assert body["points"]["available"] == 1100 and body["can_request"] and body["why_not"] is None
    assert body["rewards"] == [{"pesos": 50, "points": 500, "enough": True},
                               {"pesos": 100, "points": 1000, "enough": True},
                               {"pesos": 200, "points": 2000, "enough": False}]
    assert set(body) == {"points", "rules", "badges", "rewards", "can_request", "why_not", "requests"}
    first = ask(api).json()["request"]
    body = api.get("/api/rewards").json()
    assert body["points"] == {"earned": 1100, "spent": 500, "available": 600, "week": {"total": 0},
                              "today": {"steps": 0, "exercise": 0, "total": 0}}
    assert body["can_request"] is False and body["why_not"] == service.REQUEST_OPEN
    assert body["requests"] == [first]


def test_the_same_client_id_gives_the_first_request(api, db, me, sent):
    walk(db, me, 600)
    key = str(uuid.uuid4())
    first = ask(api, client_id=key)
    again = ask(api, client_id=key, data=b"not a picture")
    assert again.status_code == 201 and again.json() == first.json()
    assert len(sent) == 1


def test_points_never_go_below_zero(api, db, me):
    db.add(row(me))
    db.commit()
    assert api.get("/api/rewards").json()["points"] == {
        "earned": 0, "spent": 500, "available": 0, "week": {"total": 0},
        "today": {"steps": 0, "exercise": 0, "total": 0}}


def test_limits(api, db, me, make_user, monkeypatch):
    assert code(ask(api)) == (409, "not_enough_points")
    walk(db, me, 3000)
    monkeypatch.setattr(settings(), "owner_email", " ")
    assert code(ask(api)) == (409, "no_owner")
    assert api.get("/api/rewards").json()["why_not"] == service.NO_OWNER
    monkeypatch.setattr(settings(), "owner_email", "owner@example.test")

    other = make_user(goal="gain")
    db.add(row(other, pesos=100))
    db.commit()
    r = ask(api, pesos="200")
    assert code(r) == (409, "month_full") and "\u20b1100" in r.json()["error"]["message"]
    assert api.get("/api/rewards").json()["can_request"] is True
    db.add(row(other, pesos=100, status="asked"))
    db.commit()
    assert code(ask(api)) == (409, "month_full")
    assert api.get("/api/rewards").json()["why_not"] == service.MONTH_FULL


def test_one_open_request(api, db, me):
    walk(db, me, 2000)
    assert ask(api).status_code == 201
    assert code(ask(api)) == (409, "request_open")


def test_spent_points_cannot_be_used_again_but_refused_ones_can(api, db, me):
    walk(db, me, 600)
    db.add(row(me))
    db.commit()
    assert code(ask(api)) == (409, "not_enough_points")
    db.execute(delete(RewardRequest))
    db.add_all([row(me, "refused"), row(me, "cancelled")])
    db.commit()
    assert ask(api).status_code == 201


def test_the_month_starts_at_midnight_in_manila(api, db, me, make_user, at):
    walk(db, me, 600)
    other = make_user()
    late = datetime.combine(date(2026, 12, 31), time(23, 59), clock.MANILA)
    db.add(row(other, pesos=200, asked_at=late))
    db.commit()
    at(date(2026, 12, 31), time(23, 59))
    assert code(ask(api)) == (409, "month_full")
    at(date(2027, 1, 1), time(0))
    assert ask(api).status_code == 201


@pytest.mark.parametrize("form", [{"pesos": "75"}, {"pesos": "x"}, {"pesos": "-50"}, {"client_id": "x"}])
def test_wrong_fields_are_refused(api, form):
    r = ask(api, **form)
    assert code(r) == (422, "invalid") and r.json()["error"]["fields"] == list(form)


def test_bad_pictures_are_refused(api, db, me):
    walk(db, me, 600)
    form = {"pesos": "50", "client_id": str(uuid.uuid4())}
    assert code(ask(api, b"hello")) == (422, "not_a_photo")
    assert code(api.post(URL, data=form)) == (422, "not_a_photo")
    assert code(api.post(URL, json=form)) == (422, "not_a_photo")
    assert code(ask(api, b"x" * (photo.MAX_BYTES + 1))) == (413, "photo_too_big")
    assert code(ask(api, b"x" * (9 * 1024 * 1024))) == (413, "photo_too_big")
    assert db.scalar(select(func.count(RewardRequest.id))) == 0


def test_the_picture_never_reaches_the_disk(api, db, me, monkeypatch):
    walk(db, me, 600)

    def fail(*_a, **_k):
        raise AssertionError("picture written to disk")

    monkeypatch.setattr(tempfile, "TemporaryFile", fail)
    monkeypatch.setattr(tempfile.SpooledTemporaryFile, "rollover", fail)
    out = io.BytesIO()
    Image.effect_noise((2000, 2000), 100).save(out, "JPEG", quality=95)
    assert len(out.getvalue()) > 1024 * 1024
    assert ask(api, out.getvalue()).status_code == 201


@pytest.mark.parametrize("who, error", [
    (dict(goal="gain", is_demo=True), "demo_read_only"),
    (dict(goal="gain", terms="old"), "terms_needed"),
    (dict(goal="gain", eating_disorder=True), "not_available"),
    ({}, "not_available"),
])
def test_people_are_checked_before_the_picture_is_received(sign_in, make_user, monkeypatch, who, error):
    async def unread(_):
        raise AssertionError("picture received")

    monkeypatch.setattr("starlette.requests.Request.stream", unread)
    api = sign_in(make_user(**who))
    assert code(ask(api)) == (403, error)


def test_who_may_look(sign_in, make_user, client):
    assert client.get("/api/rewards").status_code == 401
    assert code(sign_in(make_user()).get("/api/rewards")) == (403, "not_available")
    demo = sign_in(make_user(goal="gain", is_demo=True)).get("/api/rewards").json()
    assert demo["can_request"] is False and "sample" in demo["why_not"]
    old = sign_in(make_user(goal="gain", terms="old")).get("/api/rewards").json()
    assert old["can_request"] is False and "terms" in old["why_not"]


def test_other_websites_cannot_ask(app, api, db, me):
    walk(db, me, 600)
    r = ask(TestClient(app, headers={"Origin": "https://evil.example"}))
    assert code(r) == (403, "bad_origin")


# Cancelling


def test_cancelling_deletes_the_picture_and_gives_the_points_back(api, db, me):
    walk(db, me, 600)
    url = f"{URL}/{ask(api).json()['request']['id']}"
    assert api.delete(url).status_code == 204
    db.expire_all()
    saved = db.scalar(select(RewardRequest))
    assert (saved.status, saved.qr, saved.decided_at) == ("cancelled", None, clock.now())
    assert api.get("/api/rewards").json()["points"]["available"] == 600
    assert code(api.delete(url)) == (409, "already_decided")


def test_only_your_own_request_can_be_cancelled(sign_in, db, me, make_user):
    theirs = row(make_user(goal="gain"), "asked", qr=b"x")
    db.add(theirs)
    db.commit()
    api = sign_in(me)
    assert code(api.delete(f"{URL}/{theirs.id}")) == (404, "request_not_found")
    assert theirs.status == "asked"


def test_cancelling_works_without_access_or_new_terms(sign_in, db, make_user):
    user = make_user(terms="old")
    mine = row(user, "asked", qr=b"x")
    db.add(mine)
    db.commit()
    assert sign_in(user).delete(f"{URL}/{mine.id}").status_code == 204


# The table and the export


@pytest.mark.parametrize("bad", [
    dict(status="paid", qr=b"x"), dict(status="lost"), dict(pesos=75), dict(points=0),
    dict(status="asked", decided_at=clock.now()), dict(status="paid", decided_at=None)])
def test_the_table_refuses_wrong_rows(db, me, bad):
    request = row(me, bad.get("status", "asked"))
    for name, value in bad.items():
        setattr(request, name, value)
    db.add(request)
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()


def test_the_table_refuses_a_second_open_request(db, me):
    db.add_all([row(me, "asked"), row(me, "asked")])
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()


def test_the_export_says_there_is_a_picture_without_giving_it(api, db, me):
    db.add_all([row(me, "asked", qr=b"\xff\xd8"), row(me, "paid")])
    db.commit()
    rows = export(db, me)["reward_requests"]
    assert sorted(r["has_qr"] for r in rows) == [False, True] and not any("qr" in r for r in rows)
    assert api.get("/api/auth/export").status_code == 200


# The email


def test_a_failed_email_does_not_break_the_request(api, db, me, monkeypatch, caplog):
    walk(db, me, 1200)
    monkeypatch.setattr(mail, "send_request", lambda *_: False)
    first = ask(api)
    assert first.status_code == 201
    api.delete(f"{URL}/{first.json()['request']['id']}")

    def broken(*_):
        raise RuntimeError(f"private {me.email}")

    monkeypatch.setattr(mail, "send_request", broken)
    assert ask(api).status_code == 201
    db.expire_all()
    assert set(db.scalars(select(RewardRequest.emailed_at))) == {None}
    assert "RuntimeError" in caplog.text and me.email not in caplog.text


# At the same moment, on real connections


@pytest.fixture
def people(engine):
    with Session(engine, expire_on_commit=False) as s:
        users = [User(email=f"rewards-{n}@example.test", password_hash="x") for n in range(4)]
        s.add_all(users)
        s.commit()
        for u in users:
            walk(s, u, 1000)
    yield users
    with Session(engine) as s:
        s.execute(delete(User).where(User.id.in_([u.id for u in users])))
        s.commit()


def together(engine, work, n=4):
    ready = Barrier(n)

    def one(i):
        with Session(engine, expire_on_commit=False) as s:
            s.scalar(select(1))  # connected before the start
            ready.wait(10)
            try:
                return work(s, i)
            except ApiError as e:
                return e.code

    with ThreadPoolExecutor(n) as pool:
        return list(pool.map(one, range(n)))


def test_one_person_asking_many_times_at_once(engine, people):
    results = together(engine, lambda s, _: service.ask(s, people[0], uuid.uuid4(), 50, picture()) and "ok")
    assert sorted(results) == ["ok"] + ["request_open"] * 3


def test_the_same_request_sent_many_times_at_once(engine, people):
    key = uuid.uuid4()
    results = together(engine, lambda s, _: service.ask(s, people[0], key, 50, picture()))
    assert len({r["id"] for r, _ in results}) == 1
    assert sum(new is not None for _, new in results) == 1


def test_many_people_at_once_cannot_pass_the_month(engine, people):
    results = together(engine, lambda s, i: service.ask(s, people[i], uuid.uuid4(), 100, picture()) and "ok")
    assert sorted(results) == ["month_full"] * 2 + ["ok"] * 2


def test_paying_and_cancelling_at_once_does_one_of_them(engine, people):
    with Session(engine) as s:
        request_id = service.ask(s, s.get_one(User, people[0].id), uuid.uuid4(), 50, picture())[1]

    def work(s, i):
        if i % 2:
            service.cancel(s, people[0], request_id)
            return "cancelled"
        return service.decide(s, request_id, "paid", None)["status"]

    results = together(engine, work)
    assert results.count("paid") == 1
    assert results.count("cancelled") <= 1
    with Session(engine) as s:
        saved = s.get_one(RewardRequest, request_id)
        assert saved.status in results and saved.qr is None


def test_no_connection_is_held_while_the_email_goes_out(engine, people, monkeypatch):
    with Session(engine) as s:
        request_id = service.ask(s, s.get_one(User, people[0].id), uuid.uuid4(), 50, picture())[1]
    held = []
    before = engine.pool.checkedout()
    monkeypatch.setattr("app.db.session", lambda: Session(engine, expire_on_commit=False))
    monkeypatch.setattr(mail, "send_request", lambda *_: held.append(engine.pool.checkedout()) or True)
    service.tell_owner(request_id)
    assert held == [before]
    with Session(engine) as s:
        assert s.get_one(RewardRequest, request_id).emailed_at is not None
    service.tell_owner(request_id)  # told only once
    assert len(held) == 1


def test_asking_and_cancelling_again_and_again_stops_for_the_day(api, db, me):
    walk(db, me, 500)
    for _ in range(service.DAY_LIMIT):
        assert api.delete(f"{URL}/{ask(api).json()['request']['id']}").status_code == 204
    assert code(ask(api)) == (409, "too_many_requests")
    page = api.get("/api/rewards").json()
    assert (page["can_request"], page["why_not"]) == (False, service.DAY_FULL)
    db.execute(update(RewardRequest).values(asked_at=clock.now() - timedelta(days=1)))
    db.commit()
    assert ask(api).status_code == 201

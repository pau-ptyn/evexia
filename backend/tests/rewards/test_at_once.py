"""Real connections, because two taps or two people can reach the server at the same moment."""
import io
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, time, timedelta
from threading import Barrier

import pytest
from fastapi import Depends, Request
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app import clock
from app import db as appdb
from app.ai import photo
from app.auth.service import TERMS
from app.config import settings
from app.deps import current_user, get_db
from app.main import create_app
from app.models import ExerciseCheck, Profile, RewardRequest, StepDay, User
from app.rewards import service
from tests.rewards.conftest import TODAY

MONDAY = clock.monday(TODAY)


def picture(**save) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (300, 300), "white").save(out, "JPEG", **save)
    return out.getvalue()


def full_weeks(user: User, weeks: int) -> list:
    """Rows that give 100 points for each of the weeks before this one."""
    days = [MONDAY - timedelta(weeks=w + 1) + timedelta(days=d) for w in range(weeks) for d in range(5)]
    return [StepDay(user_id=user.id, date=d, steps=8000) for d in days] + [
        ExerciseCheck(user_id=user.id, client_id=uuid.uuid4(), date=d, exercise="squat", reps=60, seconds=200,
                      at=datetime.combine(d, time(18), clock.MANILA)) for d in days]


@pytest.fixture(autouse=True)
def ready(engine, monkeypatch):
    """The app uses the test database and sends no email."""
    monkeypatch.setattr(appdb, "engine", lambda: engine)
    monkeypatch.setattr(settings(), "resend_api_key", "")
    monkeypatch.setattr(settings(), "rewards_month_pesos", 200)


@pytest.fixture
def people(engine, monkeypatch):
    """The first one is the owner. Each has 2,000 points."""
    with Session(engine, expire_on_commit=False) as s:
        users = [User(email=f"reward-{n}-{uuid.uuid4().hex[:8]}@example.test", password_hash="x", terms_version=TERMS,
                      profile=Profile(goal="gain", start_kg=58, goal_kg=64, height_cm=170, birth_date=date(1998, 1, 1),
                                      sex="male", activity="light", place="home", days_per_week=4, level="beginner"))
                 for n in range(4)]
        s.add_all(users)
        s.flush()
        s.add_all(row for u in users for row in full_weeks(u, 20))
        s.commit()
    monkeypatch.setattr(settings(), "owner_email", users[0].email)
    yield users
    with Session(engine) as s:
        s.execute(delete(User).where(User.id.in_([u.id for u in users])))
        s.commit()


@pytest.fixture
def call(people):
    """call(user, method, path) is one request with its own database connection."""
    app = create_app()

    def who(request: Request, s: Session = Depends(get_db)) -> User:
        return s.get_one(User, uuid.UUID(request.headers["x-user"]))

    app.dependency_overrides[current_user] = who

    def use(user, method, path, **body):
        client = TestClient(app, headers={"Origin": settings().web_origin, "x-user": str(user.id)})
        return client.request(method, f"/api/rewards{path}", **body)

    return use


@pytest.fixture
def ask(call):
    def use(user, key=None, pesos=50):
        return call(user, "POST", "/requests", files={"photo": ("qr.jpg", picture(), "image/jpeg")},
                    data={"pesos": str(pesos), "client_id": str(key or uuid.uuid4())})

    return use


def together(work, n=4):
    start = Barrier(n)

    def one(i):
        start.wait(10)
        return work(i)

    with ThreadPoolExecutor(n) as pool:
        return list(pool.map(one, range(n)))


@pytest.fixture
def side_by_side(monkeypatch):
    """All four pass the first checks before any of them can save, which is the worst moment."""
    clean, ready = photo.clean, Barrier(4)

    def slow(data):
        small = clean(data)
        ready.wait(10)
        return small

    monkeypatch.setattr(photo, "clean", slow)


def codes(answers) -> list:
    return sorted(str(r.status_code) if r.status_code < 400 else r.json()["error"]["code"] for r in answers)


def saved(engine, people) -> list[RewardRequest]:
    with Session(engine) as s:
        return list(s.scalars(select(RewardRequest).where(RewardRequest.user_id.in_([u.id for u in people]))))


def test_two_requests_give_one_open_request(engine, people, ask, side_by_side):
    answers = together(lambda _: ask(people[1]))
    assert codes(answers) == ["201"] + ["request_open"] * 3
    assert [r.status for r in saved(engine, people)] == ["asked"]


def test_the_same_client_id_is_saved_once(engine, people, ask, side_by_side):
    key = uuid.uuid4()
    answers = together(lambda _: ask(people[1], key))
    assert codes(answers) == ["201"] * 4
    assert len({r.json()["request"]["id"] for r in answers}) == 1
    assert len(saved(engine, people)) == 1


def test_the_same_client_id_saved_just_after_the_first_look(engine, people, ask, monkeypatch):
    """The second tap must get the first request, not "you already have an open request"."""
    key, look, others = uuid.uuid4(), service._same, []

    def slow(db, user, client_id):
        found = look(db, user, client_id)
        if not others:
            others.append(None)
            others[0] = ask(people[1], key)  # the other tap is saved here
        return found

    monkeypatch.setattr(service, "_same", slow)
    late = ask(people[1], key)
    assert codes([others[0], late]) == ["201", "201"]
    assert late.json() == others[0].json()
    assert len(saved(engine, people)) == 1


def test_people_together_cannot_pass_the_month_limit(engine, people, ask, side_by_side, monkeypatch):
    monkeypatch.setattr(settings(), "rewards_month_pesos", 100)
    answers = together(lambda i: ask(people[i]))
    assert codes(answers) == ["201", "201", "month_full", "month_full"]
    assert sum(r.pesos for r in saved(engine, people)) == 100


def one_result(engine, request_id) -> str:
    """The status, after checking that nothing is left of the picture."""
    with Session(engine) as s:
        status, decided_at, has_qr = s.execute(select(
            RewardRequest.status, RewardRequest.decided_at, func.length(RewardRequest.qr).isnot(None),
        ).where(RewardRequest.id == uuid.UUID(request_id))).one()
    assert decided_at and not has_qr
    return status


def test_the_owner_decides_twice(engine, people, ask, call):
    made = ask(people[1]).json()["request"]["id"]
    decisions = [{"decision": "paid", "note": None}, {"decision": "refused", "note": "Not clear"}] * 2
    answers = together(lambda i: call(people[0], "POST", f"/owner/{made}", json=decisions[i]))
    assert codes(answers) == ["200"] + ["already_decided"] * 3
    winner = next(r for r in answers if r.status_code == 200)
    assert one_result(engine, made) == winner.json()["request"]["status"]


def test_cancelling_while_the_owner_pays(engine, people, ask, call):
    made = ask(people[1]).json()["request"]["id"]

    def work(i):
        if i % 2:
            return call(people[1], "DELETE", f"/requests/{made}")
        return call(people[0], "POST", f"/owner/{made}", json={"decision": "paid", "note": None})

    answers = together(work)
    # A payment always counts, also just after the person removed the request.
    assert codes(answers) in (["200"] + ["already_decided"] * 3, ["200", "204"] + ["already_decided"] * 2)
    paid = any(r.status_code == 200 for r in answers)
    assert one_result(engine, made) == ("paid" if paid else "cancelled")
